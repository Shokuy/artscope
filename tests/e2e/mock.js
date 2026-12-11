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
    creation_date: String(1850 + ((id * 7) % 60)),
    creation_date_earliest: 1850 + ((id * 7) % 60),
    creation_date_latest: 1850 + ((id * 7) % 60),
    creators: [{ description: 'Mock Artist (French, 1840-1926)' }],
    type: 'Painting',
    images: { web: { url: `https://openaccess-cdn.clevelandart.org/mock-${id}.jpg` } },
    share_license_status: 'CC0',
    technique: 'oil on canvas',
    culture: ['France'],
    description: '<p>Mock <em>description</em> with <strong>HTML</strong>.</p>',
    url: 'https://clevelandart.org/art/mock',
  };
}

const PIXEL = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#c9b8a0"/></svg>',
);

export async function mockApi(page) {
  await page.route('https://openaccess-cdn.clevelandart.org/**', (route) => route.fulfill({ body: PIXEL, contentType: 'image/svg+xml' }));
  await page.route('https://openaccess-api.clevelandart.org/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/artworks/')) {
      const q = url.searchParams.get('q') || '';
      const empty = /^[qwxz]{8,}$/.test(q);
      const skip = Number(url.searchParams.get('skip'));
      const data = empty ? [] : Array.from({ length: 12 }, (_, i) => artwork(skip + i + 1));
      return route.fulfill({ json: { info: { total: empty ? 0 : 120 }, data } });
    }
    const id = Number(url.pathname.split('/').pop());
    return route.fulfill({ json: { data: artwork(id) } });
  });
}
