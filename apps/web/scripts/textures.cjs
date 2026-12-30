// Offline artwork for /textures. Run from apps/web with node scripts/textures.cjs.
const sharp = require(
	require.resolve("sharp", { paths: [require.resolve("next")] }),
);
const { exp, abs, sin, cos, floor, min, max, PI, hypot, pow } = Math;
const hex = (s) =>
	s
		.split(" ")
		.map((h) => [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16)));
const clamp = (t) => min(1, max(0, t));
function smooth(a, b, value) {
	const t = clamp((value - a) / (b - a));
	return t * t * (3 - 2 * t);
}
const mix = (a, b, t) => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t,
	a[2] + (b[2] - a[2]) * t,
];
const sq = (x) => x * x;
const glow = (x, y) => exp(-x * x - y * y);
const fract = (x) => x - floor(x);
function ramp(colors, t) {
	const v = clamp(t) * (colors.length - 1);
	const k = min(colors.length - 2, floor(v));
	return mix(colors[k], colors[k + 1], v - k);
}
const [cream, paper, lemon, indigo, blue] = hex(
	"fff4da fbf1da ffd63b 142563 1f4ddd",
);
const horizon = hex("fff4bc ffbd4c fe6532 a73543 532039 26172e 100e20");
const press = hex("1c2663 234fc6 5582f5 a9c6ff");
// Footer art keeps the wordmark on dark ink and puts light under the mascot.
const cobalt = hex("10112c 192361 254bba 326cf5 73b2ff fff4da");
const copper = hex("100e20 291630 6d203c dd4425 ff8915 ffd373 fff4da");
// A late afternoon print. Each row of glints is broken up differently
// so highlights grow longer and further apart towards the foreground.
const sky = hex("a8c9ff e4e6e9 fff2d7 ffe5b5");
const sea = hex("5682e4 2959c3 233d97 1b2a73 182260");
const sunset = hex("ffb220 ff8119 ff501c");
const [sunlight, mist, headland] = hex("ffe2a3 718bd4 253f9c");
function coast(x, y, phone, n, aspect) {
	const tablet = !phone && aspect < 2;
	const water = phone ? 0.605 : 0.68;
	const dx = (x - (phone ? 0.21 : 0.18)) * aspect;
	const depth = y - water;
	const radius = phone ? 0.085 : tablet ? 0.114 : 0.142;
	const dy = depth + radius * 0.58;
	const disk = hypot(dx, dy);
	let c = ramp(sky, y / water);
	c = mix(c, sunlight, 0.75 * glow(dx / 0.45, dy / 0.26));
	c = mix(c, ramp(sunset, (dy / radius + 1) * 0.62), smooth(radius + 0.001, radius - 0.001, disk));

	// Two screens, like the blue plates in the hero. Keep the sun and
	// its reflection in the gap between the two headlands.
	const a = x * aspect;
	function screen(amount, size) {
		const u = fract((a + y * 0.32) * size) - 0.5;
		const v = fract((y - a * 0.32) * size) - 0.5;
		return smooth(0.08, -0.08, hypot(u, v) - 0.74 * clamp(amount) + 0.017 * n);
	}
	const slope = x * (phone ? 1.35 : tablet ? 1.19 : 1);
	const far = 0.19 * smooth(0.36, 1.13, slope) + 0.098 * smooth(0.16, 0, x)
		+ 0.013 * cos(23 * x + 0.2) + 0.006 * sin(42 * x);
	const near = 0.27 * smooth(0.53, 1.16, slope) + 0.12 * smooth(0.16, -0.04, x)
		+ 0.012 * cos(14 * x + 0.27) + 0.009 * sin(26 * x);
	const gap = 0.065 * smooth(1.6, 0.5, abs(dx) / radius);
	const f = depth + far - 0.012 - gap;
	const h = depth + near - 0.036 - gap;
	c = mix(c, mist, screen(0.55 + f * 9, 95));
	c = mix(c, blue, screen(0.53 + h * 6, 60));
	c = mix(c, headland, smooth(0.04, 0.043, h));

	if (depth >= 0) {
		const row = Math.log(1 + depth * 9) * 26;
		const i = floor(row);
		const phase = i * (i + 37);
		const ripple = sin(a * 55 + phase) + 0.7 * sin(a * 146 + 91 * i) + 0.2 * sin(a * 511 + i);
		const line = smooth(0.07, 0.3, fract(row)) * smooth(0.91, 0.55, fract(row));
		const light = exp(-sq(dx / (radius * (0.53 + depth * 1.5))));
		const glint = smooth(0.8, 1.15, ripple * 0.58 + light);
		c = ramp(sea, depth * (phone ? 5.2 : 4) + ripple * line * 0.044);
		c = mix(c, sunlight, 0.34 * light * smooth(0.16, 0, depth));
		c = mix(c, mix(cream, sunlight, light), glint * line * (0.35 + 0.65 * light) * smooth(phone ? 0.115 : 0.19, 0.02, depth));
	}
	return [c, 4];
}

const scenes = {
	"footer-coast": coast,
	"footer-thread"(x, y, phone) {
		const d = x - 0.5;
		const edge = abs(d) * 2;
		const ridge =
			y -
			0.81 +
			0.24 * cos(6 * x + 0.48) +
			0.17 * sin(x * 5.8 + 0.4) +
			0.13 * edge -
			(phone ? 0.21 * edge : 0);
		const low = y - 0.815 + 0.12 * cos(7.4 * x + 1.3);
		let c = ramp(
			cobalt,
			0.055 +
				0.19 * y +
				0.16 * edge +
				0.16 * glow((x - 0.7) / 0.6, (y - 0.72) / 0.23),
		);
		for (const [i, h] of [ridge, low].entries()) {
			const phase =
				(h * 0.77 + 0.073 * sin(3.1 * h + 2 * x + i) + 0.085 * y) *
				(phone ? 68 : 74);
			const thread = pow(0.5 + 0.5 * cos(phase * 2 * PI), 5);
			const crest = glow(h / 0.105, 0);
			const color = ramp(
				cobalt,
				0.53 + 0.25 * crest + 0.19 * thread - 0.33 * smooth(0, 0.25, h),
			);
			c = mix(
				c,
				color,
				smooth(-0.24, 0.025, h) * (0.23 + 0.77 * thread + 0.28 * crest),
			);
		}
		const xInk = phone ? 0.23 : 0.384;
		const line = y - 0.86 + 0.095 * sin((x - xInk) * 5.6);
		const halo = glow((x - xInk) / (phone ? 0.23 : 0.19), line / 0.069);
		c = mix(c, cream, 0.9 * halo);
		c = mix(
			c,
			[255, 132, 39],
			0.87 * glow((x - xInk + 0.12) / 0.11, line / 0.036),
		);
		return [mix(c, indigo, 0.89 * smooth(0.885, 0.955, y)), 4];
	},
	"footer-glass"(x, y, phone) {
		const u = fract(x * (phone ? 26 : 65)) - 0.5;
		const d = abs(x - 0.5) * 2;
		const rib = smooth(0.23, 1, d + 0.19 * y);
		const q = x + rib * (phone ? 0.057 : 0.036) * (1.1 * u + 2 * u * u);
		const v = y + rib * (0.082 * u + 0.024 * u * u);
		const arc = v - 0.88 + 0.6 * sq(q - 0.33) + 0.02 * sin(7 * q);
		const core = glow((q - 0.28) / 0.31, arc / 0.117);
		const right = glow(
			(q - 1) / 0.24,
			(v - (phone ? 0.68 : 0.42)) / (phone ? 0.25 : 0.36),
		);
		const left = glow(
			(q + 0.035) / 0.17,
			(v - (phone ? 0.73 : 0.585)) / (phone ? 0.25 : 0.4),
		);
		let c = ramp(
			copper,
			0.038 +
				0.18 * v +
				0.5 * right +
				0.41 * left +
				0.48 * core +
				0.21 * glow(0, arc / 0.069),
		);
		const light =
			rib *
			(44 * exp(-sq((u + 0.45) * 20)) -
				28 * exp(-sq((u - 0.46) * 12)) +
				16 * u);
		const floor = smooth(0.865, 0.965, y);
		c = mix(c, [22, 15, 36], 0.92 * floor);
		return [c, 3, light * (1 - floor) * (0.5 + 0.5 * v)];
	},
	press(x, row, p, n) {
		let y = row;
		const d = x - 0.5;
		let c = mix(cream, paper, y);
		// The sun is a separate CSS layer to stay circular as the hero resizes.
		if (p) y -= 0.204 * smooth(0.53, 0.98, x);
		const h =
			y - 0.717 + 0.225 * cos(6.4 * x - 0.68) - 0.14 * sin(4.2 * x + 1.7);
		const k = y - 0.855 + 0.13 * cos(6.3 * x + 0.46) + 0.12 * x;
		// Rotated halftone screens, with ink spreading into the paper.
		function dots(a, b, amount, step) {
			const s = step * (p ? 63 : 167);
			const t = step * (p ? 97 : 88);
			const u = fract(a * s + b * t * 0.32) - 0.5;
			const v = fract(b * t - a * s * 0.32) - 0.5;
			return smooth(
				0.075,
				-0.075,
				hypot(u, v) - 0.73 * clamp(amount) + n * 0.021,
			);
		}
		const f = h + 0.035 * sin(10 * x + 3 * y);
		c = mix(c, blue, dots(x, y, 0.45 + f * 3, 0.83));
		c = mix(c, ramp(press, 0.05 + 2.3 * f), smooth(0.06, 0.064, f + 0.001 * n));
		c = mix(c, indigo, dots(x, y, 0.54 + k * 4, 1.25));
		c = mix(c, ramp(press, 0.25 + 3 * k), smooth(0.05, 0.055, k));
		c = mix(
			c,
			paper,
			smooth(0.074, 0.078, k + 0.11 * exp(-sq(d * 4))) *
				smooth(0.875, 0.95, y + 0.1 * sin(6 * x)),
		);
		c = mix(c, cream, glow(d / 0.19, (y - 0.84) / 0.15) * 0.89);
		return [c, 8];
	},
	dusk(x, y, p) {
		const d = abs(x - 0.5) * 2;
		const h = y - 0.861;
		const b = abs(h);
		const w = (p ? 0.74 : 0.53) + b * (p ? 0.08 : 0.52);
		const beam = smooth(w + 0.009 + b * 0.68, w - 0.03 - b * 1.35, d);
		let c = ramp(
			horizon,
			0.99 - 0.38 * glow((x - 0.74) / 0.44, (y - 0.41) / 0.39),
		);
		c = mix(
			c,
			ramp(horizon, 0.048 + 1.48 * b + 0.11 * sq(d) + 0.14 * (h > 0)),
			beam,
		);
		const base = exp(-b * 16) * smooth(1, 0.32, d);
		c = mix(c, lemon, 0.42 * base);
		c = mix(
			c,
			[255, 255, 236],
			smooth(0.004, 0, b) * smooth(w + 0.03, w - 0.02, d),
		);
		return [c, 4, 42 * glow((d - w) / 0.07, b / 0.017)];
	},
};
// Render the print at the widest crop of each layout. The disc stays
// circular and both headlands remain visible as the sides are trimmed.
const coastPrints = {
	desktop: [2520, 1015],
	tablet: [1925, 1015],
	phone: [1300, 1076],
};
async function draw(id, layout) {
	const p = layout === "phone";
	const footer = id.startsWith("footer-");
	const width = p ? 900 : 2520;
	const height = footer ? (p ? 1242 : 1015) : p ? 1380 : 1330;
	const print = id === "footer-coast";
	const [W, H] = print ? coastPrints[layout] : [width, height];
	const buf = Buffer.alloc(W * H * 3);
	let seed = 19;
	function rand() {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	}
	const paint = scenes[id];
	for (let j = 0, k = 0; j < H; j++)
		for (let i = 0; i < W; i++) {
			const n = (rand() + rand() + rand() - 1.5) * 2;
			const [c, g, l = 0] = paint(i / W, j / H, p, n, W / H);
			for (let a = 0; a < 3; a++)
				buf[k++] = max(0, min(255, Math.round(c[a] + n * g + l)));
		}
	const img = sharp(buf, { raw: { width: W, height: H, channels: 3 } });
	await img
		.webp({ quality: print ? 83 : 89, smartSubsample: true })
		.toFile(`public/textures/${id}${layout === "desktop" ? "" : "-" + layout}.webp`);
}
(async () => {
	for (const name of Object.keys(scenes))
		if (process.argv.length === 2 || process.argv.includes(name)) {
			const layouts = name === "footer-coast" ? Object.keys(coastPrints) : ["desktop", "phone"];
			for (const layout of layouts) await draw(name, layout);
		}
})();
