import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'AgenticWhale',
  description: 'The knowledge library for an agentic business ecosystem',

  head: [
    [
      'link',
      {
        rel: 'icon',
        type: 'image/png',
        href: '/surfingwhale-logo.png'
      }
    ],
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
      { text: 'Home', link: '/' },
      { text: 'Vision', link: '/01_VISION/PRODUCT_VISION' },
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
          { text: 'Agent Library', link: '/04_AGENT_LIBRARY/' },
          { text: 'Product Ecosystem', link: '/05_BUSINESS_ECOSYSTEM/PRODUCT_MAP' }
        ]
      },
      {
        text: 'Knowledge',
        items: [
          { text: 'Research', link: '/06_RESEARCH/' },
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
