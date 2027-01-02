import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'AgenticWhale',
  description: 'The door to every SurfingWhale project, and its knowledge library',
  lang: 'id-ID',
  cleanUrls: true,
  // Site data in its own file, not an inline script, so the CSP can stay strict.
  metaChunk: true,
  // Private app: keep it out of search engines (robots.txt says the same).
  transformHead: () => [['meta', { name: 'robots', content: 'noindex, nofollow' }]],

  // GitHub shows README.md for a folder, VitePress wants index.md. Without this, /06_RESEARCH/ and its neighbours are 404.
  rewrites: {
    ':dir/README.md': ':dir/index.md'
  },

  head: [
    [
      'link',
      {
        rel: 'icon',
        type: 'image/png',
        href: '/surfingwhale-logo.png'
      }
    ],
    ['link', { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' }],
    ['script', { src: '/passkey.js', defer: '' }],
    [
      'link',
      {
        rel: 'manifest',
        href: '/site.webmanifest'
      }
    ],
    [
      'link',
      {
        rel: 'mask-icon',
        href: '/safari-pinned-tab.svg',
        color: '#4EDEA3'
      }
    ],
    [
      'meta',
      {
        name: 'theme-color',
        content: '#0F1418'
      }
    ]
  ],

  themeConfig: {
    logo: '/surfingwhale-logo.png',

    nav: [
      { text: 'Dashboard', link: '/' },
      { text: 'Library', link: '/library' },
      { text: 'Architecture', link: '/03_ARCHITECTURE/SYSTEM_OVERVIEW' },
      { text: 'Roadmap', link: '/02_GOALS_AND_ROADMAP/ROADMAP' }
    ],

    sidebar: [
      {
        text: 'Foundation',
        items: [
          { text: 'Vision', link: '/01_VISION/PRODUCT_VISION' },
          { text: 'Goals', link: '/02_GOALS_AND_ROADMAP/GOALS' },
          { text: 'Roadmap', link: '/02_GOALS_AND_ROADMAP/ROADMAP' }
        ]
      },
      {
        text: 'System',
        items: [
          { text: 'Architecture', link: '/03_ARCHITECTURE/SYSTEM_OVERVIEW' },
          { text: 'Nahkoda (navigator)', link: '/03_ARCHITECTURE/NAVIGATOR' },
          { text: 'AI Access Pattern', link: '/03_ARCHITECTURE/AI_ACCESS_PATTERN' },
          { text: 'Lead Routing', link: '/03_ARCHITECTURE/LEAD_ROUTING' },
          { text: 'Security', link: '/03_ARCHITECTURE/SECURITY' },
          { text: 'Agent Library', link: '/04_AGENT_LIBRARY/' },
          { text: 'Finance Assistant', link: '/04_AGENT_LIBRARY/FINANCE_ASSISTANT' },
          { text: 'Product Builder', link: '/04_AGENT_LIBRARY/PRODUCT_BUILDER' },
          { text: 'Product Ecosystem', link: '/05_BUSINESS_ECOSYSTEM/PRODUCT_MAP' }
        ]
      },
      {
        text: 'Knowledge',
        items: [
          { text: 'Research', link: '/06_RESEARCH/' },
          { text: 'Engineering Flow', link: '/06_RESEARCH/RES-0001-engineering-flow' },
          { text: 'Experiments', link: '/07_EXPERIMENTS/' },
          { text: 'Decisions', link: '/08_DECISIONS/' }
        ]
      }
    ],

    search: {
      provider: 'local'
    },

    socialLinks: [
      {
        icon: 'github',
        link: 'https://github.com/SurfingWhale/AgenticWhale'
      }
    ]
  }
})
