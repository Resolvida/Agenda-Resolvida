import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

export default {
	darkMode: ["class"],
	content: [
		"./pages/**/*.{ts,tsx}",
		"./components/**/*.{ts,tsx}",
		"./app/**/*.{ts,tsx}",
		"./src/**/*.{ts,tsx}",
	],
	prefix: "",
	theme: {
		container: {
			center: true,
			padding: '2rem',
			screens: {
				'2xl': '1400px'
			}
		},
		extend: {
			fontFamily: {
				display: ['Sora', 'ui-sans-serif', 'system-ui', 'sans-serif'],
				body: ['"DM Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
				serif: ['"Instrument Serif"', 'Georgia', 'Cambria', 'serif']
			},
			colors: {
				lp: {
					charcoal: 'rgb(var(--lp-charcoal) / <alpha-value>)',
					graphite: 'rgb(var(--lp-graphite) / <alpha-value>)',
					surface: 'rgb(var(--lp-surface) / <alpha-value>)',
					champagne: 'rgb(var(--lp-champagne) / <alpha-value>)',
					'champagne-ink': 'rgb(var(--lp-champagne-ink) / <alpha-value>)',
					offwhite: 'rgb(var(--lp-offwhite) / <alpha-value>)',
					muted: 'rgb(var(--lp-muted) / <alpha-value>)',
					line: 'rgb(var(--lp-line) / <alpha-value>)',
					paper: 'rgb(var(--lp-paper) / <alpha-value>)'
				},
				admin: {
					bg: 'rgb(var(--admin-bg) / <alpha-value>)',
					panel: 'rgb(var(--admin-panel) / <alpha-value>)',
					soft: 'rgb(var(--admin-soft) / <alpha-value>)',
					text: 'rgb(var(--admin-text) / <alpha-value>)',
					muted: 'rgb(var(--admin-muted) / <alpha-value>)',
					line: 'rgb(var(--admin-line) / <alpha-value>)',
					accent: 'rgb(var(--admin-accent) / <alpha-value>)'
				},
				border: 'hsl(var(--border))',
				input: 'hsl(var(--input))',
				ring: 'hsl(var(--ring))',
				background: 'hsl(var(--background))',
				foreground: 'hsl(var(--foreground))',
				primary: {
					DEFAULT: 'hsl(var(--primary))',
					foreground: 'hsl(var(--primary-foreground))',
					ink: 'hsl(var(--primary-ink))'
				},
				secondary: {
					DEFAULT: 'hsl(var(--secondary))',
					foreground: 'hsl(var(--secondary-foreground))'
				},
				destructive: {
					DEFAULT: 'hsl(var(--destructive))',
					foreground: 'hsl(var(--destructive-foreground))'
				},
				muted: {
					DEFAULT: 'hsl(var(--muted))',
					foreground: 'hsl(var(--muted-foreground))'
				},
				accent: {
					DEFAULT: 'hsl(var(--accent))',
					foreground: 'hsl(var(--accent-foreground))'
				},
				popover: {
					DEFAULT: 'hsl(var(--popover))',
					foreground: 'hsl(var(--popover-foreground))'
				},
				card: {
					DEFAULT: 'hsl(var(--card))',
					foreground: 'hsl(var(--card-foreground))'
				},
				sidebar: {
					DEFAULT: 'hsl(var(--sidebar-background))',
					foreground: 'hsl(var(--sidebar-foreground))',
					primary: 'hsl(var(--sidebar-primary))',
					'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
					accent: 'hsl(var(--sidebar-accent))',
					'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
					border: 'hsl(var(--sidebar-border))',
					ring: 'hsl(var(--sidebar-ring))'
				}
			},
			borderRadius: {
				lg: 'var(--radius)',
				md: 'calc(var(--radius) - 2px)',
				sm: 'calc(var(--radius) - 4px)'
			},
			keyframes: {
				'accordion-down': {
					from: {
						height: '0'
					},
					to: {
						height: 'var(--radix-accordion-content-height)'
					}
				},
				'accordion-up': {
					from: {
						height: 'var(--radix-accordion-content-height)'
					},
					to: {
						height: '0'
					}
				}
			},
			animation: {
				'accordion-down': 'accordion-down 0.2s ease-out',
				'accordion-up': 'accordion-up 0.2s ease-out'
			}
		}
	},
	plugins: [tailwindcssAnimate],
} satisfies Config;
