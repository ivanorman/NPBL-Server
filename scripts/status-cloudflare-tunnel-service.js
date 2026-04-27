'use strict';

const {spawnSync} = require('child_process');

const label = 'com.npbl.cloudflared';
const result = spawnSync('launchctl', ['print', `gui/${process.getuid()}/${label}`], {
	stdio: 'inherit',
});
process.exit(result.status || 0);
