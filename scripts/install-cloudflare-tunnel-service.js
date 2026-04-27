'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');

const root = path.resolve(__dirname, '..');
const label = 'com.npbl.cloudflared';
const launchAgentsDir = path.join(os.homedir(), 'Library', 'LaunchAgents');
const logDir = path.join(root, 'logs', 'cloudflared');
const plistPath = path.join(launchAgentsDir, `${label}.plist`);
const cloudflaredPath = '/opt/homebrew/bin/cloudflared';
const configPath = path.join(root, 'cloudflared', 'npbl-showdown.yml');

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
		<string>${cloudflaredPath}</string>
		<string>tunnel</string>
		<string>--config</string>
		<string>${configPath}</string>
		<string>run</string>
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
		<key>PATH</key>
		<string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
	</dict>
</dict>
</plist>
`;

fs.writeFileSync(plistPath, plist);

spawnSync('launchctl', ['bootout', `gui/${process.getuid()}`, plistPath], {stdio: 'ignore'});
const result = spawnSync('launchctl', ['bootstrap', `gui/${process.getuid()}`, plistPath], {stdio: 'inherit'});
if (result.status) process.exit(result.status);

spawnSync('launchctl', ['enable', `gui/${process.getuid()}/${label}`], {stdio: 'inherit'});
spawnSync('launchctl', ['kickstart', '-k', `gui/${process.getuid()}/${label}`], {stdio: 'inherit'});

console.log(`Installed ${label}`);
console.log(`Public URL: https://playnpbl.org/`);
console.log(`Logs: ${logDir}`);
