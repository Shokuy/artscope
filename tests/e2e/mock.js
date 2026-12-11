// Offline stand-in for the API, used only when MOCK_API=1.
// It lets the interface be developed without internet; the real check
// of the app (and every screenshot in the report) uses the real API.

const TITLES = ['Water Lilies', 'Nighthawks', 'The Bedroom', 'American Gothic', 'Paris Street; Rainy Day',
  'A Sunday on La Grande Jatte', 'The Child\'s Bath', 'Stacks of Wheat', 'Self-Portrait', 'The Old Guitarist',
  'At the Moulin Rouge', 'Mother and Child'];

function artwork(id) {
  return {
    id,
    title: `${TITLES[id % TITLES.length]} (mock ${id})`,
    artist_title: 'Mock Artist',
    artist_display: 'Mock Artist\nFrench, 1840-1926',
    date_display: String(1850 + (id % 60)),
    image_id: `mock-${id}`,
    artwork_type_title: 'Painting',
    is_public_domain: true,
    thumbnail: { alt_text: 'Mock picture' },
    medium_display: 'Oil on canvas',
    description: '<p>Mock <em>description</em> with <strong>HTML</strong>.</p>',
  };
}

const PIXEL = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#c9b8a0"/></svg>',
);

export async function mockApi(page) {
  await page.route('https://www.artic.edu/iiif/**', (route) => route.fulfill({ body: PIXEL, contentType: 'image/svg+xml' }));
  await page.route('https://api.artic.edu/**', (route) => {
    const url = new URL(route.request().url());
    const config = { iiif_url: 'https://www.artic.edu/iiif/2' };
    if (url.pathname.endsWith('/artworks/search')) {
      const params = JSON.parse(url.searchParams.get('params'));
      const empty = (params.q || '').length > 8 && !/\s/.test(params.q) && /^[qwxz]+$/.test(params.q);
      const total = empty ? 0 : 120;
      const start = (params.page - 1) * 12;
      const data = empty ? [] : Array.from({ length: 12 }, (_, i) => artwork(start + i + 1));
      return route.fulfill({ json: { pagination: { total }, data, config } });
    }
    const id = Number(url.pathname.split('/').pop());
    return route.fulfill({ json: { data: artwork(id), config } });
  });
}
