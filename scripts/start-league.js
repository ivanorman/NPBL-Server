'use strict';

const {spawn} = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const children = [];

function run(name, command, args, options = {}) {
	const child = spawn(command, args, {
		cwd: options.cwd || root,
		env: {...process.env, ...options.env},
		stdio: ['ignore', 'pipe', 'pipe'],
	});
	children.push(child);
	child.stdout.on('data', data => process.stdout.write(`[${name}] ${data}`));
	child.stderr.on('data', data => process.stderr.write(`[${name}] ${data}`));
	child.on('error', err => {
		if (shuttingDown) return;
		console.error(`[${name}] failed to start: ${err.stack || err.message}`);
		shutdown(1);
	});
	child.on('exit', code => {
		if (shuttingDown) return;
		console.error(`[${name}] exited with code ${code}`);
		shutdown(code || 1);
	});
	return child;
}

let shuttingDown = false;
function shutdown(code = 0) {
	shuttingDown = true;
	for (const child of children) {
		if (!child.killed) child.kill('SIGTERM');
	}
	setTimeout(() => process.exit(code), 250).unref();
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

run('server', process.execPath, ['pokemon-showdown', 'start'], {cwd: path.join(root, 'server-asl')});
run('client', process.execPath, [path.join(root, 'scripts/serve-client.js')]);

console.log('League stack starting...');
console.log('Open http://localhost:8080/ on the host machine.');
