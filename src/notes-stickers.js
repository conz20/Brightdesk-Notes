// Original Brightdesk stickers. Each one is a small drawing on a white cut-out edge.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskNotesStickers = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const SIZES = Object.freeze({ small: 64, medium: 112, large: 176 });
  const INK = '#2b2b33';

  const round = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  const box = (x, y, width, height, r, fill) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" fill="${fill}"/>`;
  const shape = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
  const line = (d, colour = INK, width = 2.6) =>
    `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

  const STAR = 'M32 9l7 15 16 2-12 11 3 17-14-8-14 8 3-17L9 26l16-2z';
  const HEART = 'M32 53C14 41 9 32 9 24a11.500 11.500 0 0 1 23-3 11.500 11.500 0 0 1 23 3c0 8-5 17-23 29z';
  const BUBBLE = 'M13 13h38a6 6 0 0 1 6 6v19a6 6 0 0 1-6 6H30l-11 10V44h-6a6 6 0 0 1-6-6V19a6 6 0 0 1 6-6z';
  const CLOUD = 'M18 47a11 11 0 0 1-1-22 15 15 0 0 1 28-3 12.500 12.500 0 0 1 2 25z';
  const FLAME = 'M33 7c3 10 16 15 16 30a17 17 0 0 1-34 1c0-8 4-11 6-17 3 3 5 5 5 8 5-5 8-12 7-22z';

  const face = (colour, parts) => ({
    edge: round(32, 32, 24, colour),
    art: round(32, 32, 24, colour) + parts
  });
  const eyes = round(24, 28, 2.8, INK) + round(40, 28, 2.8, INK);
  const sign = (d, colour, parts) => ({
    edge: shape(d, colour),
    art: shape(d, colour) + parts
  });

  const LIST = [
    ['Faces', 'happy', 'Happy face', face('#ffcf3f', eyes + line('M22 38c5 7 15 7 20 0'))],
    [
      'Faces',
      'laughing',
      'Laughing face',
      face(
        '#ffcf3f',
        line('M20 29c2-4 6-4 8 0M36 29c2-4 6-4 8 0') + shape('M20 36h24c-1 15-23 15-24 0z', INK) + shape('M26 45c3-3 9-3 12 0-3 3-9 3-12 0z', '#f2777a')
      )
    ],
    ['Faces', 'cool', 'Cool face', face('#ffcf3f', shape('M14 23h16l4 2 4-2h12c0 14-13 14-16 5h-2c-3 9-18 9-18-5z', INK) + line('M24 42c5 4 11 4 16-1'))],
    ['Faces', 'thinking', 'Thinking face', face('#ffcf3f', eyes + line('M19 21l8 1M36 22l9-4M25 42h10') + round(47, 49, 6, '#f0a53a'))],
    [
      'Faces',
      'sleepy',
      'Sleepy face',
      face('#9fb8ff', line('M20 30c2 3 6 3 8 0M36 30c2 3 6 3 8 0') + round(32, 42, 4, INK) + line('M46 9h9l-9 10h9', '#4a5fc4', 2.8))
    ],
    [
      'Faces',
      'worried',
      'Worried face',
      face('#ffb26b', eyes + line('M19 23l8-3M45 23l-8-3M23 44c5-6 13-6 18 0') + shape('M49 33c3 5 4 8 0 9-4-1-3-4 0-9z', '#4aa8e0'))
    ],
    [
      'Well done',
      'gold-star',
      'Gold star',
      sign(STAR, '#ffc83a', shape('M32 9l7 15 16 2-23 7z', '#ffdf85') + line('M25 33h.1M39 33h.1', INK, 5) + line('M27 39c3 3 7 3 10 0'))
    ],
    ['Well done', 'heart', 'Heart', sign(HEART, '#ef5a6f', line('M17 24c0-4 2-6 5-7', '#ffc2cb', 4))],
    [
      'Well done',
      'trophy',
      'Trophy',
      {
        edge: shape('M16 9h32v5h8c0 12-5 17-12 18-2 4-5 6-8 7v7h8v9H20v-9h8v-7c-3-1-6-3-8-7C13 31 8 26 8 14h8z', '#fff'),
        art:
          line('M17 17h-5c0 7 3 10 8 11M47 17h5c0 7-3 10-8 11', '#d99a15', 4) +
          shape('M17 9h30c0 18-3 29-15 29S17 27 17 9z', '#ffc83a') +
          box(28, 37, 8, 9, 0, '#d99a15') +
          box(20, 46, 24, 9, 2, '#8a5a2c') +
          line('M24 15c0 8 1 12 4 16', '#ffe6a0', 3.4)
      }
    ],
    [
      'Well done',
      'ribbon',
      'First prize',
      {
        edge: round(32, 26, 18, '#fff') + shape('M21 36l-5 20 9-4 5 6 4-18 4 18 5-6 8 4-6-20z', '#fff'),
        art:
          shape('M22 36l-6 20 9-4 5 6 4-20z', '#2b7fc9') +
          shape('M42 36l6 20-9-4-5 6-4-20z', '#2b7fc9') +
          round(32, 26, 18, '#4aa8e0') +
          round(32, 26, 12, '#fff') +
          line('M28 23l4-3v12', '#2b7fc9', 3.6)
      }
    ],
    [
      'Well done',
      'rocket',
      'Rocket',
      {
        edge: shape('M32 5c10 8 13 18 12 28l7 8v10l-11-4H24l-11 4V41l7-8C19 23 22 13 32 5z', '#fff') + shape('M25 46h14l-7 14z', '#fff'),
        art:
          shape('M26 46h12l-6 14z', '#ffb03a') +
          shape('M20 32l-7 9v10l11-5zM44 32l7 9v10l-11-5z', '#e0524d') +
          shape('M32 5c12 10 14 24 8 42H24C18 29 20 15 32 5z', '#eef1f7') +
          shape('M32 5c5 4 8 8 9 13H23c1-5 4-9 9-13z', '#e0524d') +
          round(32, 28, 5.5, '#3b8fd0')
      }
    ],
    [
      'Well done',
      'party',
      'Party popper',
      {
        edge: shape('M19 25l22 20-31 12z', '#fff') + round(44, 17, 14, '#fff'),
        art:
          shape('M19 25l22 20-31 12z', '#8a5bd0') +
          shape('M15 36l14 13-7 3-9-9z', '#c9a7f5') +
          line('M29 24c-3-6 1-10 4-12M40 34c6 1 10-2 13-5M35 28L48 14', '#ef5a6f', 3) +
          round(46, 8, 2.6, '#ffc83a') +
          round(54, 20, 2.6, '#3bb273') +
          round(38, 13, 2.4, '#4aa8e0') +
          round(50, 36, 2.4, '#ffc83a')
      }
    ],
    [
      'Study',
      'idea',
      'Idea',
      {
        edge: shape('M32 6a19 19 0 0 1 11 34v10a5 5 0 0 1-5 6H26a5 5 0 0 1-5-6V40A19 19 0 0 1 32 6z', '#fff'),
        art:
          shape('M32 6a19 19 0 0 1 10 34H22A19 19 0 0 1 32 6z', '#ffd84a') +
          line('M27 40l-3-13 5 3 3-4 3 4 5-3-3 13', '#d08f10', 2.4) +
          box(23, 41, 18, 12, 3, '#8a8f9c') +
          line('M24 47h16', '#5d626e', 2)
      }
    ],
    [
      'Study',
      'book',
      'Open book',
      {
        edge: shape('M6 14c9-4 18-3 26 2 8-5 17-6 26-2v36c-9-3-18-2-26 3-8-5-17-6-26-3z', '#fff'),
        art:
          shape('M6 14c9-4 18-3 26 2v37c-8-5-17-6-26-3z', '#4f9be0') +
          shape('M58 14c-9-4-18-3-26 2v37c8-5 17-6 26-3z', '#3a7fc2') +
          line('M12 23c5-1 9-1 14 1M12 31c5-1 9-1 14 1M38 24c5-2 9-2 14-1M38 32c5-2 9-2 14-1', '#fff', 2.4)
      }
    ],
    [
      'Study',
      'pencil',
      'Pencil',
      {
        edge: shape('M44 7l13 13-34 34-16 4 4-17z', '#fff'),
        art:
          shape('M38 13l13 13-28 28-13-13z', '#ffb53a') +
          shape('M44 7l13 13-6 6-13-13z', '#ef7f8d') +
          shape('M10 41l13 13-16 4z', '#f7deb8') +
          shape('M8 51l5 5-6 2z', INK) +
          line('M43 19L16 46', '#d98c12', 2.2)
      }
    ],
    ['Study', 'question', 'Question', sign(BUBBLE, '#7c6be0', line('M26 24c0-8 13-8 13 0 0 5-6 5-6 10', '#fff', 4) + round(33, 39.5, 2.6, '#fff'))],
    ['Study', 'important', 'Important', sign('M32 8l26 45H6z', '#f2a52c', line('M32 24v14', INK, 5) + round(32, 46, 3, INK))],
    ['Study', 'done', 'Done', sign('M32 7c7 5 13 6 21 6 1 20-6 35-21 44C17 48 10 33 11 13c8 0 14-1 21-6z', '#35a866', line('M21 32l8 8 15-17', '#fff', 5.4))],
    [
      'Every day',
      'coffee',
      'Coffee',
      {
        edge: shape('M11 22h36v4c14-1 14 19-2 19-2 7-7 11-16 11S11 50 11 36z', '#fff') + shape('M19 5h18v14H19z', '#fff'),
        art:
          line('M46 29c9-1 9 12-1 12', '#b5533c', 4.6) +
          shape('M12 23h34v14c0 12-7 18-17 18s-17-6-17-18z', '#d9694e') +
          box(12, 22, 34, 6, 3, '#6b3a26') +
          line('M22 17c-3-4 3-6 0-10M33 17c-3-4 3-6 0-10', '#a9afba', 3)
      }
    ],
    [
      'Every day',
      'sunny',
      'Sunny',
      {
        edge: round(32, 32, 26, '#fff'),
        art:
          line('M32 7v6M32 51v6M7 32h6M51 32h6M14 14l5 5M45 45l5 5M50 14l-5 5M19 45l-5 5', '#f5a623', 4) +
          round(32, 32, 14, '#ffc83a') +
          round(27, 30, 1.8, INK) +
          round(37, 30, 1.8, INK) +
          line('M27 36c3 3 7 3 10 0', INK, 2)
      }
    ],
    [
      'Every day',
      'rainy',
      'Rainy',
      {
        edge: shape(CLOUD, '#fff') + shape('M16 40h34v18H16z', '#fff'),
        art: shape(CLOUD, '#9db4cf') + line('M22 50l-3 7M33 50l-3 7M44 50l-3 7', '#3f8fd6', 4)
      }
    ],
    [
      'Every day',
      'plant',
      'Plant',
      {
        edge: shape('M15 37h34l-5 20H20z', '#fff') + shape('M32 38C14 36 10 24 12 13c12 0 19 5 20 12 1-9 8-16 21-17 2 14-5 28-21 30z', '#fff'),
        art:
          shape('M32 38C14 36 10 24 12 13c14 0 21 8 20 25z', '#4cb06a') +
          shape('M32 38C31 20 38 9 53 8c2 14-5 28-21 30z', '#2f8f52') +
          line('M32 38c-3-9-8-14-13-18M32 38c2-11 8-18 14-23', '#1f6b3b', 1.8) +
          shape('M17 38h30l-4 19H21z', '#d9764e') +
          box(15, 36, 34, 7, 2, '#b95c37')
      }
    ],
    [
      'Every day',
      'travel',
      'Travel',
      {
        edge: box(9, 18, 46, 37, 6, '#fff') + box(21, 8, 22, 14, 5, '#fff'),
        art:
          line('M24 20v-8h16v8', '#7a4a1f', 4) +
          box(10, 19, 44, 35, 6, '#c98544') +
          box(18, 19, 6, 35, 0, '#8f5826') +
          box(40, 19, 6, 35, 0, '#8f5826') +
          round(32, 37, 6, '#ffd56b')
      }
    ],
    [
      'Every day',
      'birthday',
      'Birthday',
      {
        edge: box(9, 27, 46, 30, 5, '#fff') + box(23, 5, 18, 24, 5, '#fff'),
        art:
          box(29, 16, 6, 14, 2, '#4aa8e0') +
          shape('M32 6c4 5 4 9 0 9s-4-4 0-9z', '#ffb03a') +
          box(10, 29, 44, 27, 5, '#f7c6d4') +
          shape('M10 34a5 5 0 0 1 5-6h34a5 5 0 0 1 5 6c-2 8-9 8-11 1-2 8-9 8-11 1-2 7-9 7-11-1-2 7-9 7-11-1z', '#e8608a') +
          line('M15 48h34', '#e8608a', 3)
      }
    ],
    ['Every day', 'flame', 'On fire', sign(FLAME, '#f2683c', shape('M32 29c2 5 9 8 9 15a9 9 0 0 1-18 0c0-5 2-7 4-9 2 1 3 2 3 4 2-3 3-6 2-10z', '#ffc83a'))],
    [
      'Every day',
      'music',
      'Music',
      {
        edge: round(32, 32, 25, '#fff'),
        art: round(32, 32, 24, '#c25bb8') + line('M26 43V21l17-4v21', '#fff', 4) + round(22.5, 43, 4.8, '#fff') + round(39.5, 38, 4.8, '#fff')
      }
    ]
  ].map(([group, id, name, { edge, art }]) => Object.freeze({ group, id, name, edge, art }));

  const byId = new Map(LIST.map(sticker => [sticker.id, sticker]));

  // The edge is the same outline with a thick line around it: grey first, then white on top.
  function draw(id) {
    const sticker = byId.get(id);
    if (!sticker) return null;
    const around = (colour, width) =>
      `<g fill="${colour}" stroke="${colour}" stroke-width="${width}" stroke-linejoin="round">${sticker.edge.replace(/ fill="[^"]*"/g, '')}</g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="176" height="176">${around('#c9c9d1', 7)}${around('#fff', 5.4)}${sticker.art}</svg>`;
  }

  const write = (id, size) => `${id} ${size}\n${byId.get(id).name}`;
  function read(text) {
    const [, id, size, name] = /^([a-z][a-z-]*) (small|medium|large)\n(.+)$/.exec(text) || [];
    return id ? { id, size, name } : null;
  }

  return Object.freeze({ LIST, SIZES, draw, read, write });
});
