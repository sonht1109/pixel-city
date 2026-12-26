// Colors of well-known operators in each country. There are no logos or names on
// the vehicles. Weights are artistic. A country without a table uses the world list.
export const brands = {
  world: {
    taxis: [{ name: 'city cab', weight: 1, body: 'sedan', color: 0xffc326, checks: true }],
    couriers: [
      { name: 'teal courier', weight: 1, color: 0x16b685 },
      { name: 'orange courier', weight: 1, color: 0xff7838 },
      { name: 'blue courier', weight: 1, color: 0x307ceb },
    ],
    buses: [0xffad26, 0x16b685, 0xed4e4a, 0x307ceb].map((color) => ({ weight: 1, color })),
  },
  VN: {
    taxis: [
      { name: 'Green SM', weight: 6, body: 'hatch', color: 0x19c3c0, belt: 0xfff8e6 },
      { name: 'Mai Linh', weight: 2, body: 'mpv', color: 0x1f9d55, belt: 0xfff8e6 },
      { name: 'Vinasun', weight: 2, body: 'mpv', color: 0xfffaf0, belt: 0xd9362b },
    ],
    couriers: [
      { name: 'Grab', weight: 4, color: 0x12a150 },
      { name: 'ShopeeFood', weight: 3, color: 0xf4602c },
    ],
    bikeTaxis: [
      { name: 'Green SM', weight: 4, color: 0x19c3c0 },
      { name: 'Grab', weight: 3, color: 0x12a150 },
      { name: 'Be', weight: 2, color: 0xffc71f },
    ],
    buses: [{ name: 'Green bus', weight: 1, color: 0x43b649 }],
  },
  TH: {
    taxis: [
      { name: 'cooperative, pink', weight: 4, body: 'sedan', color: 0xff5fa8 },
      // Cabs that belong to their drivers have a green top and a yellow body.
      { name: 'owner driver', weight: 4, body: 'sedan', color: 0xffc91f, top: 0x1f9d55 },
      { name: 'cooperative, blue', weight: 1, body: 'sedan', color: 0x2f74d0 },
      { name: 'cooperative, orange', weight: 1, body: 'sedan', color: 0xff7a2e },
    ],
    couriers: [
      { name: 'Grab', weight: 5, color: 0x0b8043 },
      { name: 'LINE MAN', weight: 4, color: 0x4fd05a },
      { name: 'ShopeeFood', weight: 1, color: 0xf4602c },
    ],
    bikeTaxis: [{ name: 'Grab', weight: 1, color: 0x0b8043 }],
    buses: [
      { name: 'BMTA', weight: 3, color: 0xd9362b },
      { name: 'Thai Smile Bus', weight: 2, color: 0x24408e },
    ],
  },
}
