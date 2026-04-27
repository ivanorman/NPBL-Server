// NPBL only exposes the single custom league format players should use.
// The underlying mechanics come from the Champions NatDex Draft mod data.

export const Formats: import('../sim/dex-formats').FormatList = [
	{
		section: "NPBL",
		column: 1,
	},
	{
		name: "[Gen 9] NPBL Champions NatDex Draft",
		mod: 'gen9championsnatdexdraft',
		teraPreviewDefault: true,
		ruleset: [
			'Standard Draft', '+Unobtainable', '+Past', 'Min Source Gen = 1',
			'Tera Type Preview',
			'Dynamax Clause', 'Z-Move Clause', 'CFZ Clause',
		],
		onValidateSet(set) {
			if (set.moves.map(x => this.toID(this.dex.moves.get(x).realMove) || x).includes('hiddenpower')) {
				return [`Hidden Power is banned.`];
			}
		},
	},
];
