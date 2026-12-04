/* =========================================================
   CRACK SANTY — shared data (flavour palette + products)
   Used by both the 3D scene and the UI.
   ========================================================= */
window.CS_DATA = {
  /* Pack label palette. c1/c2 = pack gradient, word = "SANTY" colour,
     band = flavour ribbon, ink = dark print colour. */
  FLAV: {
    classic: {
      name: 'CLASSIC MIX', tag: 'THE ORIGINAL',
      c1: '#FFE44D', c2: '#FF9A0A', ray: 'rgba(255,255,255,.22)', dot: 'rgba(120,40,0,.16)',
      ink: '#2A0E02', word: '#FFFFFF', shadow: '#B3470A',
      band: '#2A0E02', bandText: '#FFE44D', pill: '#FF3B1F', pillText: '#FFFFFF'
    },
    chilli: {
      name: 'HOT CHILLI', tag: 'EXTRA HOT',
      c1: '#FF5B2E', c2: '#D4110C', ray: 'rgba(255,214,102,.20)', dot: 'rgba(90,0,0,.22)',
      ink: '#3A0503', word: '#FFF6E9', shadow: '#7A0606',
      band: '#FFC21A', bandText: '#3A0503', pill: '#3A0503', pillText: '#FFC21A'
    },
    mint: {
      name: 'MINT MASALA', tag: 'FRESH & ZESTY',
      c1: '#4DF5B0', c2: '#00A868', ray: 'rgba(255,255,255,.24)', dot: 'rgba(0,70,45,.20)',
      ink: '#03261A', word: '#FFFFFF', shadow: '#006B45',
      band: '#03261A', bandText: '#4DF5B0', pill: '#FFFFFF', pillText: '#03261A'
    },
    sweet: {
      name: 'SWEET PAPRI', tag: 'TEA-TIME TREAT',
      c1: '#FF86C0', c2: '#EE2A80', ray: 'rgba(255,255,255,.24)', dot: 'rgba(110,0,60,.18)',
      ink: '#3D0522', word: '#FFFFFF', shadow: '#A3105A',
      band: '#FFE44D', bandText: '#3D0522', pill: '#3D0522', pillText: '#FF86C0'
    },
    dal: {
      name: 'DAL MOTH', tag: 'FEATHERY',
      c1: '#FFB04A', c2: '#E2620A', ray: 'rgba(255,255,255,.22)', dot: 'rgba(110,40,0,.18)',
      ink: '#2E1203', word: '#FFFFFF', shadow: '#9A3C06',
      band: '#2E1203', bandText: '#FFB04A', pill: '#FF3B1F', pillText: '#FFFFFF'
    },
    chevra: {
      name: 'CHEVRA', tag: 'FLAKY',
      c1: '#A27BFF', c2: '#5A22E0', ray: 'rgba(255,255,255,.20)', dot: 'rgba(30,0,110,.25)',
      ink: '#180552', word: '#FFFFFF', shadow: '#34109C',
      band: '#3BF0A6', bandText: '#180552', pill: '#180552', pillText: '#A27BFF'
    },
    papri: {
      name: 'MASALA PAPRI', tag: 'PAPER-THIN',
      c1: '#5FE8F5', c2: '#0A9CC2', ray: 'rgba(255,255,255,.24)', dot: 'rgba(0,60,80,.20)',
      ink: '#03222B', word: '#FFFFFF', shadow: '#066A8A',
      band: '#03222B', bandText: '#5FE8F5', pill: '#FF3B1F', pillText: '#FFFFFF'
    },
    family: {
      name: 'FAMILY PACK', tag: '6 PACKS',
      c1: '#3A1A66', c2: '#12061F', ray: 'rgba(255,194,26,.13)', dot: 'rgba(255,194,26,.18)',
      ink: '#0A0412', print: '#FFE9B0', word: '#FFC21A', shadow: '#8A2A0A',
      band: '#FFC21A', bandText: '#12061F', pill: '#FF3B1F', pillText: '#FFFFFF'
    }
  },

  /* The four flavours featured in the scroll-through flavour stage. */
  FLAVOURS: [
    {
      key: 'classic', name: 'Classic Mix', ghost: 'CLASSIC MIX', heat: 1, heatLabel: 'Mild',
      desc: 'The original — dal sev, chevra, peanuts and papri in a masala balance that never misses.',
      weight: '200 g', price: 260, product: 'classic'
    },
    {
      key: 'chilli', name: 'Hot Chilli', ghost: 'HOT CHILLI', heat: 3, heatLabel: 'Fiery',
      desc: 'Red chilli heat that hits first, then a warm masala finish. The bravest flavour in the range.',
      weight: '200 g', price: 280, product: 'chilli'
    },
    {
      key: 'mint', name: 'Mint Masala', ghost: 'MINT MASALA', heat: 2, heatLabel: 'Zesty',
      desc: 'Cool mint and green chilli meet flaky chevra. Fresh, zesty and gone in seconds.',
      weight: '200 g', price: 250, product: 'mint'
    },
    {
      key: 'sweet', name: 'Sweet Papri', ghost: 'SWEET PAPRI', heat: 0, heatLabel: 'Sweet',
      desc: 'Sugar, cardamom and ghee over a shattering papri base. Chai’s best friend.',
      weight: '200 g', price: 260, product: 'sweet'
    }
  ],

  /* Store details used by the checkout: WhatsApp ordering, cash on delivery
     and the delivery fee rule. `whatsapp` is the number in international
     format without '+' or spaces (country code first). */
  STORE: {
    name: 'Crack Santy',
    whatsapp: '923001234567',
    whatsappDisplay: '+92 300 1234567',
    phone: '+923001234567',
    email: 'orders@cracksanty.pk',
    freeDeliveryOver: 2000,
    deliveryFee: 150
  },

  /* Products. To use a real photo instead of the 3D pack render, set
     `photo` to an image path, e.g. photo: 'assets/products/classic.jpg'. */
  PRODUCTS: [
    {
      meters: { crunch: 10, heat: 5, tang: 6 }, id: 'classic', name: 'Santy Classic Mix',
      desc: 'The original — dal sev, chevra, peanuts & papri in perfect masala balance.',
      price: 260, was: 320, weight: '200 g', cat: ['sav'], tag: 'BESTSELLER',
      label: 'classic', rating: 4.9, reviews: 412, photo: ''
    },
    {
      meters: { crunch: 9, heat: 10, tang: 5 }, id: 'chilli', name: 'Santy Hot Chilli',
      desc: 'Red chilli heat that hits first, then a warm masala finish. Bravest flavour.',
      price: 280, was: null, weight: '200 g', cat: ['sav', 'spicy'], tag: 'HOT',
      label: 'chilli', rating: 4.8, reviews: 286, photo: ''
    },
    {
      meters: { crunch: 9, heat: 6, tang: 9 }, id: 'mint', name: 'Santy Mint Masala',
      desc: 'Cool mint, green chilli and flaky chevra. Fresh, zesty, dangerously moreish.',
      price: 250, was: null, weight: '200 g', cat: ['sav'], tag: 'NEW',
      label: 'mint', rating: 4.7, reviews: 94, photo: ''
    },
    {
      meters: { crunch: 10, heat: 4, tang: 5 }, id: 'dal-moth', name: 'Santy Dal Moth',
      desc: 'Classic dal moth — flaky, feathery and impossibly light. Disappears in seconds.',
      price: 240, was: null, weight: '175 g', cat: ['sav', 'spicy'], tag: 'CRUNCHY',
      label: 'dal', rating: 4.9, reviews: 198, photo: ''
    },
    {
      meters: { crunch: 9, heat: 5, tang: 7 }, id: 'chevra', name: 'Santy Chevra',
      desc: 'Flattened rice tossed with sev and peanuts. Light, flaky, loudly crunchy.',
      price: 250, was: 290, weight: '200 g', cat: ['sav'], tag: 'SALE',
      label: 'chevra', rating: 4.7, reviews: 143, photo: ''
    },
    {
      meters: { crunch: 10, heat: 8, tang: 7 }, id: 'papri', name: 'Santy Masala Papri',
      desc: 'Paper-thin papri blasted with our signature masala. The sound is the point.',
      price: 230, was: null, weight: '175 g', cat: ['sav', 'spicy'], tag: null,
      label: 'papri', rating: 4.7, reviews: 121, photo: ''
    },
    {
      meters: { crunch: 10, heat: 1, tang: 4 }, id: 'sweet', name: 'Santy Sweet Papri',
      desc: 'A sweet twist — sugar, cardamom and ghee over a shattering papri base.',
      price: 260, was: null, weight: '200 g', cat: ['sweet'], tag: 'NEW',
      label: 'sweet', rating: 4.6, reviews: 87, photo: ''
    },
    {
      meters: { crunch: 10, heat: 7, tang: 7 }, id: 'family', name: 'Family Tandoor Pack',
      desc: 'Six packs, four flavours. Built for dawat nights and very hungry cousins.',
      price: 1499, was: 1950, weight: '6 packs', cat: ['bundle', 'sav'], tag: 'BEST VALUE',
      label: 'family', rating: 5.0, reviews: 256, photo: ''
    }
  ]
};
