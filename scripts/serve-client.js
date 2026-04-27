'use strict';

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const {URL} = require('url');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.CLIENT_PORT || 8080);
const host = process.env.CLIENT_BIND_ADDRESS || '0.0.0.0';
const clientIndex = path.join(root, 'play.pokemonshowdown.com', 'league-client.html');
const replayRoot = path.join(root, 'replays');
const authStoreFile = path.join(root, 'config', 'npbl-auth.json');
const authSecretFile = path.join(root, 'config', 'npbl-auth-secret.txt');

const types = {
	'.css': 'text/css; charset=utf-8',
	'.gif': 'image/gif',
	'.html': 'text/html; charset=utf-8',
	'.ico': 'image/x-icon',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.js': 'text/javascript; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.map': 'application/json; charset=utf-8',
	'.mp3': 'audio/mpeg',
	'.ogg': 'audio/ogg',
	'.png': 'image/png',
	'.svg': 'image/svg+xml; charset=utf-8',
	'.txt': 'text/plain; charset=utf-8',
	'.wasm': 'application/wasm',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
};

function send(res, status, body, headers = {}) {
	res.writeHead(status, headers);
	res.end(body);
}

function sendJSON(res, status, body, headers = {}) {
	send(res, status, JSON.stringify(body), {
		'Content-Type': 'application/json; charset=utf-8',
		'Cache-Control': 'no-cache',
		...headers,
	});
}

function toID(text) {
	return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function ensureAuthSecret() {
	try {
		const secret = fs.readFileSync(authSecretFile, 'utf8').trim();
		if (secret) return secret;
	} catch {}
	const secret = crypto.randomBytes(32).toString('hex');
	fs.writeFileSync(authSecretFile, `${secret}\n`);
	return secret;
}

const authSecret = ensureAuthSecret();

function readAuthStore() {
	try {
		const data = JSON.parse(fs.readFileSync(authStoreFile, 'utf8'));
		return {
			accounts: data.accounts || {},
			sessions: data.sessions || {},
		};
	} catch {
		return {accounts: {}, sessions: {}};
	}
}

function writeAuthStore(store) {
	fs.writeFileSync(authStoreFile, `${JSON.stringify(store, null, 2)}\n`);
}

function parseCookies(req) {
	const header = req.headers.cookie;
	const cookies = {};
	if (!header) return cookies;
	for (const entry of header.split(';')) {
		const equalsIndex = entry.indexOf('=');
		if (equalsIndex < 0) continue;
		const key = entry.slice(0, equalsIndex).trim();
		const value = entry.slice(equalsIndex + 1).trim();
		cookies[key] = decodeURIComponent(value);
	}
	return cookies;
}

function readBody(req) {
	return new Promise((resolve, reject) => {
		let body = '';
		req.setEncoding('utf8');
		req.on('data', chunk => {
			body += chunk;
			if (body.length > 1024 * 1024) {
				reject(new Error('Request body too large'));
				req.destroy();
			}
		});
		req.on('end', () => resolve(body));
		req.on('error', reject);
	});
}

function getChallengeValue(challstr) {
	const value = String(challstr || '');
	if (!value.includes('|')) return value;
	const parts = value.split('|');
	if (parts.length >= 2) return parts[1];
	return value;
}

function createAssertion(challstr, userid, userType, hostname) {
	const challenge = getChallengeValue(challstr);
	const timestamp = Math.floor(Date.now() / 1000);
	const tokenData = [challenge, userid, userType, timestamp, hostname].join(',');
	const signature = crypto.createHmac('sha256', authSecret).update(tokenData).digest('hex');
	return `${tokenData};${signature}`;
}

function makeSession(store, userid) {
	const sessionId = crypto.randomBytes(24).toString('hex');
	store.sessions[sessionId] = {
		userid,
		createdAt: Date.now(),
	};
	return sessionId;
}

function clearUserSessions(store, userid) {
	for (const [sessionId, session] of Object.entries(store.sessions)) {
		if (session.userid === userid) delete store.sessions[sessionId];
	}
}

function getAccountByName(store, username) {
	const userid = toID(username);
	if (!userid) return null;
	const account = store.accounts[userid];
	if (!account) return null;
	return {userid, account};
}

function getSessionAccount(store, req) {
	const cookies = parseCookies(req);
	const sessionId = cookies.npblsid;
	if (!sessionId) return null;
	const session = store.sessions[sessionId];
	if (!session) return null;
	const account = store.accounts[session.userid];
	if (!account) {
		delete store.sessions[sessionId];
		return null;
	}
	return {sessionId, userid: session.userid, account};
}

function validateUsername(username) {
	const name = String(username || '').trim();
	const userid = toID(name);
	if (!userid) return {error: 'Usernames must contain at least one letter or number.'};
	if (userid.length > 18) return {error: 'Usernames must be 18 characters or shorter.'};
	return {name, userid};
}

async function handleAction(req, res, url) {
	const hostname = url.hostname || 'playnpbl.org';
	let body = '';
	try {
		body = await readBody(req);
	} catch {
		return sendJSON(res, 413, {actionerror: 'Request too large.'});
	}
	const params = new URLSearchParams(body);
	const act = params.get('act') || '';
	const challstr = params.get('challstr') || '';
	const username = params.get('username') || params.get('name') || params.get('userid') || '';
	const store = readAuthStore();
	const sessionAccount = getSessionAccount(store, req);
	const sessionCookieAttrs = ['Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=1209600'];
	if (['getassertion', 'login', 'register', 'upkeep'].includes(act)) {
		console.log(`[auth] act=${act} user=${username} challstr=${challstr} challenge=${getChallengeValue(challstr)}`);
	}

	switch (act) {
	case 'getassertion': {
		const userid = toID(params.get('userid'));
		if (!userid) return send(res, 200, ';;This username is invalid.', {'Content-Type': 'text/plain; charset=utf-8'});
		if (store.accounts[userid]) {
			return send(res, 200, ';', {'Content-Type': 'text/plain; charset=utf-8'});
		}
		return send(
			res,
			200,
			createAssertion(challstr, userid, '1', hostname),
			{'Content-Type': 'text/plain; charset=utf-8'}
		);
	}
	case 'login': {
		const candidate = getAccountByName(store, params.get('name'));
		if (!candidate || candidate.account.password !== String(params.get('pass') || '')) {
			return sendJSON(res, 200, {error: 'Wrong password.'});
		}
		clearUserSessions(store, candidate.userid);
		const sessionId = makeSession(store, candidate.userid);
		writeAuthStore(store);
		return sendJSON(res, 200, {
			curuser: {
				loggedin: true,
				username: candidate.account.name,
				userid: candidate.userid,
			},
			assertion: createAssertion(challstr, candidate.userid, '2', hostname),
		}, {
			'Set-Cookie': `npblsid=${sessionId}; ${sessionCookieAttrs.join('; ')}`,
		});
	}
	case 'register': {
		const password = String(params.get('password') || '');
		const confirm = String(params.get('cpassword') || '');
		const validated = validateUsername(params.get('username'));
		if (validated.error) return sendJSON(res, 200, {actionerror: validated.error});
		if (password.length < 1) return sendJSON(res, 200, {actionerror: 'Password is required.'});
		if (password !== confirm) return sendJSON(res, 200, {actionerror: 'Passwords do not match.'});
		if (store.accounts[validated.userid]) {
			return sendJSON(res, 200, {actionerror: 'This username is already registered.'});
		}
		store.accounts[validated.userid] = {
			name: validated.name,
			password,
			createdAt: Date.now(),
		};
		clearUserSessions(store, validated.userid);
		const sessionId = makeSession(store, validated.userid);
		writeAuthStore(store);
		return sendJSON(res, 200, {
			curuser: {
				loggedin: true,
				username: validated.name,
				userid: validated.userid,
			},
			assertion: createAssertion(challstr, validated.userid, '2', hostname),
		}, {
			'Set-Cookie': `npblsid=${sessionId}; ${sessionCookieAttrs.join('; ')}`,
		});
	}
	case 'upkeep': {
		if (sessionAccount) {
			return sendJSON(res, 200, {
				username: sessionAccount.account.name,
				loggedin: true,
				assertion: createAssertion(challstr, sessionAccount.userid, '2', hostname),
			});
		}
		const requestedName = parseCookies(req).showdown_username;
		if (!requestedName) return sendJSON(res, 200, {});
		const validated = validateUsername(requestedName);
		if (validated.error) return sendJSON(res, 200, {});
		if (store.accounts[validated.userid]) {
			return sendJSON(res, 200, {
				username: store.accounts[validated.userid].name,
				loggedin: false,
				assertion: ';',
			});
		}
		return sendJSON(res, 200, {
			username: validated.name,
			loggedin: false,
			assertion: createAssertion(challstr, validated.userid, '1', hostname),
		});
	}
	case 'logout': {
		if (sessionAccount) {
			delete store.sessions[sessionAccount.sessionId];
			writeAuthStore(store);
		}
		return sendJSON(res, 200, {actionsuccess: true}, {
			'Set-Cookie': 'npblsid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
		});
	}
	case 'changepassword': {
		if (!sessionAccount) return sendJSON(res, 200, {actionerror: 'You must be logged in.'});
		const oldPassword = String(params.get('oldpassword') || '');
		const newPassword = String(params.get('password') || '');
		const confirmPassword = String(params.get('cpassword') || '');
		if (sessionAccount.account.password !== oldPassword) {
			return sendJSON(res, 200, {actionerror: 'Your old password was incorrect.'});
		}
		if (!newPassword) return sendJSON(res, 200, {actionerror: 'Password is required.'});
		if (newPassword !== confirmPassword) {
			return sendJSON(res, 200, {actionerror: 'Passwords do not match.'});
		}
		sessionAccount.account.password = newPassword;
		store.accounts[sessionAccount.userid] = sessionAccount.account;
		writeAuthStore(store);
		return sendJSON(res, 200, {actionsuccess: true});
	}
	default:
		return sendJSON(res, 404, {actionerror: 'Unsupported action.'});
	}
}

function resolvePath(requestUrl) {
	const url = new URL(requestUrl, `http://localhost:${port}`);
	let pathname = decodeURIComponent(url.pathname);
	if (pathname === '/') pathname = '/play.pokemonshowdown.com/league-client.html';
	const file = path.resolve(root, `.${pathname}`);
	if (!file.startsWith(root + path.sep) && file !== root) return null;
	return file;
}

function resolveReplayPath(pathname) {
	const ext = path.extname(pathname).toLowerCase();
	if (!['.json', '.log'].includes(ext)) return null;
	const basename = path.basename(pathname, ext);
	if (!basename || basename.includes('/')) return null;
	let replayId = basename.startsWith('battle-') ? basename.slice(7) : basename;
	replayId = replayId.replace(/-[a-z0-9]+pw$/i, '');
	if (!replayId) return null;
	return path.join(replayRoot, `${replayId}${ext}`);
}

function shouldServeClientApp(pathname) {
	if (!pathname || pathname === '/') return false;
	if (pathname.startsWith('/showdown/')) return false;
	return !path.extname(pathname);
}

function sendFile(res, target) {
	fs.readFile(target, (readErr, data) => {
		if (readErr) return send(res, 404, 'Not found');
		send(res, 200, data, {
			'Content-Type': types[path.extname(target).toLowerCase()] || 'application/octet-stream',
			'Cache-Control': 'no-store',
		});
	});
}

const server = http.createServer((req, res) => {
	if (!req.url) return send(res, 400, 'Bad request');
	const url = new URL(req.url, `http://localhost:${port}`);
	if (url.pathname === '/') {
		res.writeHead(302, {'Location': '/play.pokemonshowdown.com/league-client.html'});
		res.end();
		return;
	}
	if (url.pathname === '/action' || url.pathname === '/action.php') {
		if (req.method !== 'POST') return sendJSON(res, 405, {actionerror: 'Method not allowed.'});
		void handleAction(req, res, url);
		return;
	}
	const replayFile = resolveReplayPath(url.pathname);
	if (replayFile) {
		fs.stat(replayFile, statErr => {
			if (statErr) return send(res, 404, 'Not found');
			sendFile(res, replayFile);
		});
		return;
	}
	const file = resolvePath(req.url);
	if (!file) return send(res, 403, 'Forbidden');

	fs.stat(file, (statErr, stats) => {
		if (statErr) {
			if (shouldServeClientApp(url.pathname)) {
				return sendFile(res, clientIndex);
			}
			return send(res, 404, 'Not found');
		}
		const target = stats.isDirectory() ? path.join(file, 'index.html') : file;
		sendFile(res, target);
	});
});

server.listen(port, host, () => {
	console.log(`Client: http://localhost:${port}/`);
	console.log(`LAN URL: http://<this-computer-ip>:${port}/`);
});
