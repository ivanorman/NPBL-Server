'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');

const labels = ['com.npbl.showdown', 'com.asl.league-showdown'];
const launchAgentsDir = path.join(os.homedir(), 'Library', 'LaunchAgents');

for (const label of labels) {
	const plistPath = path.join(launchAgentsDir, `${label}.plist`);
	spawnSync('launchctl', ['bootout', `gui/${process.getuid()}`, plistPath], {stdio: 'ignore'});
	try {
		fs.unlinkSync(plistPath);
	} catch (err) {
		if (err.code !== 'ENOENT') throw err;
	}
}

console.log(`Uninstalled NPBL Showdown service`);
