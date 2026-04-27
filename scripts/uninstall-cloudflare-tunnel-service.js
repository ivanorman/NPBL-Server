'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');

const label = 'com.npbl.cloudflared';
const plistPath = path.join(os.homedir(), 'Library', 'LaunchAgents', `${label}.plist`);

spawnSync('launchctl', ['bootout', `gui/${process.getuid()}`, plistPath], {stdio: 'ignore'});

try {
	fs.unlinkSync(plistPath);
} catch (err) {
	if (err.code !== 'ENOENT') throw err;
}

console.log(`Uninstalled ${label}`);
