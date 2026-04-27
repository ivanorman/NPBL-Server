'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');

const root = path.resolve(__dirname, '..');
const label = 'com.npbl.showdown';
const oldLabels = ['com.asl.league-showdown'];
const launchAgentsDir = path.join(os.homedir(), 'Library', 'LaunchAgents');
const logDir = path.join(root, 'logs', 'launchd');
const plistPath = path.join(launchAgentsDir, `${label}.plist`);
const nodePath = process.execPath;
const servicePath = [
	path.dirname(nodePath),
	'/opt/homebrew/bin',
	'/usr/local/bin',
	'/usr/bin',
	'/bin',
	'/usr/sbin',
	'/sbin',
].join(':');

fs.mkdirSync(launchAgentsDir, {recursive: true});
fs.mkdirSync(logDir, {recursive: true});

const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
	"http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key>
	<string>${label}</string>
	<key>ProgramArguments</key>
	<array>
		<string>${nodePath}</string>
		<string>${path.join(root, 'scripts', 'start-league.js')}</string>
	</array>
	<key>WorkingDirectory</key>
	<string>${root}</string>
	<key>RunAtLoad</key>
	<true/>
	<key>KeepAlive</key>
	<true/>
	<key>StandardOutPath</key>
	<string>${path.join(logDir, 'stdout.log')}</string>
	<key>StandardErrorPath</key>
	<string>${path.join(logDir, 'stderr.log')}</string>
	<key>EnvironmentVariables</key>
	<dict>
		<key>CLIENT_PORT</key>
		<string>8080</string>
		<key>PS_PORT</key>
		<string>8000</string>
		<key>PATH</key>
		<string>${servicePath}</string>
	</dict>
</dict>
</plist>
`;

fs.writeFileSync(plistPath, plist);

for (const oldLabel of oldLabels) {
	const oldPath = path.join(launchAgentsDir, `${oldLabel}.plist`);
	spawnSync('launchctl', ['bootout', `gui/${process.getuid()}`, oldPath], {stdio: 'ignore'});
	try {
		fs.unlinkSync(oldPath);
	} catch (err) {
		if (err.code !== 'ENOENT') throw err;
	}
}
spawnSync('launchctl', ['bootout', `gui/${process.getuid()}`, plistPath], {stdio: 'ignore'});
const result = spawnSync('launchctl', ['bootstrap', `gui/${process.getuid()}`, plistPath], {stdio: 'inherit'});
if (result.status) process.exit(result.status);

spawnSync('launchctl', ['enable', `gui/${process.getuid()}/${label}`], {stdio: 'inherit'});
spawnSync('launchctl', ['kickstart', '-k', `gui/${process.getuid()}/${label}`], {stdio: 'inherit'});

console.log(`Installed ${label}`);
console.log(`Client URL: http://localhost:8080/`);
console.log(`Logs: ${logDir}`);
