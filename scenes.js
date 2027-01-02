// Draws the picture at the foot of each card, and picks the colours of every card. The seed varies the hills.
//
// The themes a person can pick on the Profile page. Each has its places (see PLACES below for the drawings) and its colours:
// [by day, for dark mode], each in the order sky, low, ink, far, mid, near, orb. A card gets a place and colours of its own, never
// those of the card before it (see backdrop).
const LOOKS = {
  landscapes: { name: 'Landscapes', times: { morning: [0, 4, 7, 8, 10], day: [1, 5, 6, 9, 11, 12], evening: [0, 2, 3, 7, 8, 10] }, colors: [
      ['#f9c784 #f28f5b #3b1524 #d9694f #a93f4c #5f2142 #fff1cf', '#2b1320 #5a2533 #fbeadb #4b1f30 #371628 #1c0a15 #f7d9a8'],
      ['#bfe3e6 #8cc9d2 #0d3440 #5da3b3 #2f7a90 #14505f #fffbe8', '#0d2a33 #1f5563 #e6f5f3 #1b4a57 #123a46 #071b22 #dff1e6'],
      ['#d9d3f0 #f2b9b0 #2a1d4a #a193cb #6d5da6 #3a2c70 #fff4e6', '#1b1533 #45366b #f0eafa #372c5c #281f47 #110c22 #e6dcf5'],
      ['#12283f #2b5670 #f4eedc #21465f #17344a #0a1c2b #f7ecc4', '#12283f #2b5670 #f4eedc #21465f #17344a #0a1c2b #f7ecc4'],
      ['#fbe29a #f7c65b #46250a #dd9a35 #b86f1e #7a4110 #fff8dc', '#2a1a0a #5f3d14 #faeccb #4c3010 #38230b #1a0f04 #f6dc96'],
      ['#dcedc4 #b4d99a #17351f #7db873 #478b56 #1f5638 #fffbe0', '#11261a #2b5738 #eaf5dd #214a2e #183823 #0a1a10 #f0efc0'],
      ['#dfeaf3 #f3e3e6 #1d3148 #b9cbdc #86a2bd #35536f #fff8ec', '#1c2b3a #2f4962 #f2f7fa #4d6b86 #2a4259 #111b24 #fbf1ea'],
      ['#fbd3dc #f7b7b0 #471a2e #e08ca0 #b55a7b #6b2b4e #fff3e4', '#381629 #5e2645 #fdedf1 #81395c #56223e #220e19 #fcded2'],
      ['#fbdcae #f0a868 #43200d #d9793f #a84a2a #5f2618 #fff4d6', '#31140c #542115 #fdf1df #75311d #4c1e13 #1e0c08 #fad9b0'],
      ['#c9e4dc #f2d9b4 #17383a #8dbcae #4f8f8a #1f5355 #fffaea', '#102b2c #1b494b #e9f4f1 #2d6565 #194244 #0a1b1b #faeed7'],
      ['#e9c9e8 #f7b89c #3a1840 #c183b4 #8a4e90 #4d2459 #fff0dc', '#28132e #44204e #f6e9f6 #5f316a #3e1d47 #190c1c #fcdcc6'],
      ['#b9d7f2 #dcecf5 #14304f #86aed6 #4f7fb3 #234d7d #fffbe4', '#122841 #1f446e #e3effa #305c8d #1c3e64 #0b1928 #f3f6ea'],
      ['#eee7b2 #d6cc7a #35330d #b3ad53 #7f8236 #444a1b #fffbe0', '#23260e #3c4118 #f8f5e0 #565b23 #363b16 #161809 #f1ebbc'],
    ],
    // Which of these colours suit each place.
    places: { dawn: [0, 10, 7, 8], water: [1, 9, 11, 10, 0], peaks: [2, 11, 10, 6], night: [3], wheat: [4, 8, 12], field: [5, 12, 9, 11], forest: [8, 5, 9, 2], snow: [6, 11, 2], river: [5, 9, 7, 12, 4], blossom: [7, 10, 5], cliffs: [1, 11, 0, 3, 10], rows: [2, 10, 12, 4], clouds: [11, 7, 0, 2, 6] } },
  desert: { name: 'Desert', times: { morning: [0, 1, 4, 6], day: [0, 3, 5, 6, 7], evening: [1, 2, 4, 6] }, colors: [
      ['#fde3b3 #f8c98a #45210f #e8a765 #cf7f43 #7d3d1c #fff6dc', '#2b190c #5f3a1a #fbe9cd #503115 #3a230e #1b0f05 #f7d99a'],
      ['#fbc9a0 #f29a74 #431729 #d5694b #a8443d #602331 #ffefcf', '#2e131a #63291f #fdeadb #54231e #3c1719 #1d090d #f8cfa0'],
      ['#e3cfe6 #f3b7a4 #35194a #c08aa0 #8d5a82 #4a2a56 #fff2e0', '#201430 #4e2d4c #f3e8f7 #412743 #2e1a34 #150a1a #f0dcc8'],
      ['#cfe8e0 #f5dfae #17393a #e6b878 #c08a4c #6a4420 #fffae6', '#10282a #4c4324 #eef5e6 #453a1f #322a17 #161207 #f5e5b0'],
      ['#f6d6d0 #eeb08c #3f1c1c #cf8064 #a05548 #5c2b2b #fff1dc', '#301616 #512626 #fbefec #703834 #4a2222 #1d0e0e #f9dac0'],
      ['#d4dff0 #f7d8b5 #22304a #d8a27c #a66d5e #573645 #fff7e4', '#2d1c24 #4d303d #eef2f9 #6f464c #462b37 #1c1116 #fcecd4'],
      ['#fbe6a2 #f5b35f #47210b #dd8a3c #ab5a26 #642c14 #fffbe2', '#34170a #582712 #fdf5da #793a19 #502310 #200e06 #fce2b4'],
      ['#e6e6c8 #eac98f #35300f #c8a55f #93763c #54421d #fffce6', '#2c220f #4a3a1a #f5f5e9 #675226 #433517 #1b1509 #f8eac8'],
    ],
    places: ['mesas', 'dunes', 'arch', 'oasis', 'canyon'] },
  mountain: { name: 'Mountain', times: { morning: [0, 1, 3, 6], day: [0, 2, 4, 7], evening: [1, 3, 5, 6] }, colors: [
      ['#d6e6f2 #f4d6c2 #1b2f4a #a5bcd4 #6a8cb0 #274666 #fff8ea', '#0f1f33 #2c4a68 #e8f0fa #274360 #1a304a #0a1522 #e9eef8'],
      ['#f7d5cf #f3b39d #3b1d3f #c79bb7 #8d6a98 #46305f #fff3e2', '#271629 #583a55 #f8e9f2 #4a3150 #34213b #170d1c #f5d9cf'],
      ['#d9ead9 #c3dcb8 #16352d #93b8a6 #558a78 #1f4d42 #fffde8', '#0e231d #28503f #e7f5ec #234638 #173229 #081712 #e6f1cf'],
      ['#fbe3b0 #f3c07e #40260f #c7a07a #8f6c56 #4b3329 #fff8e0', '#2a1d10 #5c4326 #faeed8 #4d3924 #36281a #18110a #f6dda6'],
      ['#cfe9f0 #e9f3f1 #123a48 #9cc6d1 #5a98a9 #1f5465 #fffdf0', '#102c35 #1b4a59 #ecf6f9 #316879 #194351 #0a1b20 #f7faf0'],
      ['#e6d4f0 #f9cfae #33194b #b593cc #7b5a9f #3f2a66 #fff4dc', '#211635 #37255a #f5eef9 #513877 #322252 #140d21 #fde7cc'],
      ['#f9d0b0 #ee9f86 #451d1d #cb7b72 #93525c #512a3b #fff1d6', '#2a161f #472534 #fdecdf #653645 #41222f #1a0d13 #f9d4ba'],
      ['#e7ebc6 #c5d69c #28350f #9fb46c #6b8546 #36501f #fffde0', '#1c2a10 #30461b #f5f7e8 #46602b #2b4019 #111a0a #ebefc8'],
    ],
    places: ['range', 'lake', 'mist', 'valley'] },
  ocean: { name: 'Ocean', times: { morning: [1, 2, 4, 7], day: [0, 2, 3, 6], evening: [1, 3, 5, 7] }, colors: [
      ['#c6e6ee #9fd3e0 #0b3346 #6fb4c8 #3586a2 #124f69 #fffbe6', '#0b2433 #1c5066 #e2f3f8 #1a475a #113445 #061721 #dcf0ee'],
      ['#fcd2ae #f6a98b #3c1c3a #d0808a #7d5a8a #3a3364 #fff2d2', '#2a1730 #5c3350 #fbe8ea #4b2c4b #302247 #130d22 #f8d3b0'],
      ['#cdeee2 #a3ddce #0c3a36 #6cc0b2 #2f9488 #115a55 #fffde6', '#0a2826 #1c554e #e2f6ef #194a44 #103633 #051917 #e0f3dc'],
      ['#d3dcea #b4c3d8 #1a2b45 #8499b8 #526c93 #263d62 #fdf8ee', '#141d2e #32455f #e9eef8 #2b3c55 #1d2b40 #0a111d #e5e9f0'],
      ['#fbe0b4 #f3b98f #3b2517 #7db7b4 #3f8a93 #1c535f #fff8de', '#0f2b31 #194954 #fdf3e1 #26646f #16424c #091b1e #fbe2c2'],
      ['#dccff2 #f2bfd0 #2d1a4c #9c8bcf #6a5cab #37306e #fff2e2', '#1d1939 #302a61 #f1ecfa #463d80 #2c2658 #120f23 #fae0dc'],
      ['#bcd4f5 #dbe9fb #12294f #7ba3e0 #416fb8 #1d427f #fffdec', '#0f2242 #1a3a70 #e4eefb #285090 #173566 #091529 #f2f6f1'],
      ['#f8c8c8 #f5dcc0 #431b2b #c7828f #8a5273 #4a2c50 #fff4e0', '#26172a #412746 #fce9e9 #5d375a #3b2340 #180e1a #fcecd5'],
    ],
    places: ['waves', 'islands', 'cliffs', 'towers'] },
  space: { name: 'Space', times: { morning: [1, 3, 6, 7], day: [1, 2, 3, 6], evening: [0, 3, 4, 5, 7] }, colors: [
      ['#141a3a #38386e #f1eefc #4b4a8c #2b2d5e #0d1029 #f6e6b8', '#10142e #30305f #f1eefc #3e3d78 #24264f #0a0c20 #f6e6b8'],
      ['#ddd6f5 #f3c9da #2a1c52 #b3a3e0 #7f6cc0 #3b2c7a #fff6e4', '#17112e #3d2f63 #efeafb #473775 #241c40 #0e091d #efdff5'],
      ['#d0e8f0 #d8d4f4 #1a2b52 #9db4e0 #6280bf #2a407c #fffbe8', '#0b1730 #27406b #e6eefb #2c4a78 #172743 #070e1e #dcebf5'],
      ['#fbd5c6 #eeb3c4 #401a45 #d391b5 #9a5f9a #4f2a68 #fff4dc', '#26112a #57304f #fae9f2 #5a3355 #311a31 #150816 #f8d6c2'],
      ['#10233f #2f5f7d #e6f4fb #3f7590 #234a66 #0b1c30 #f3ecc6', '#0a192b #17334b #e6f4fb #18354e #10253b #060f1a #f3ecc6'],
      ['#2a1038 #6a2e59 #fbeaf6 #8b4478 #582552 #220b2c #f9dcc0', '#1f0a28 #3d183f #fbeaf6 #401941 #2d1034 #130618 #f9dcc0'],
      ['#cdeee6 #cfdcf6 #12383f #93c5c9 #5792a3 #245566 #fffce6', '#132c35 #204b5a #ebf8f5 #336778 #1d4452 #0c1b21 #eef1ec'],
      ['#fbe3b4 #f6bfa8 #45221a #dfa08a #a9676c #5d3350 #fff8dc', '#301b2a #522d46 #fdf4e1 #744358 #4a2940 #1e101a #fce4ca'],
    ],
    places: ['saturn', 'earthrise', 'comet', 'galaxy'] },
  // Only soft gradients of black, white and gray, or of one colour, with no drawing.
  paintings: null,  // only its place in Settings, filled in below
  plain: { name: 'Basic', times: { morning: [0, 1, 4, 6], day: [0, 1, 2, 5, 6], evening: [2, 3, 4, 7] }, colors: [
      ['#fbfbfb #d2d2d2 #1b1b1b #c4c4c4 #8a8a8a #3a3a3a #ffffff', '#121212 #3a3a3a #f1f1f1 #333333 #262626 #0c0c0c #ececec'],
      ['#dcdcdc #f7f7f7 #1b1b1b #c4c4c4 #8a8a8a #3a3a3a #ffffff', '#2c2c2c #101010 #f1f1f1 #333333 #262626 #0c0c0c #ececec'],
      ['#efefef #b9b9b9 #161616 #a8a8a8 #777777 #333333 #ffffff', '#1b1b1b #2d2d2d #f4f4f4 #474747 #292929 #101010 #ececec'],
      ['#1d1d1d #5a5a5a #fafafa #4a4a4a #333333 #161616 #f2f2f2', '#0a0a0a #2e2e2e #ededed #2b2b2b #1f1f1f #080808 #e4e4e4'],
      ['#f7ddd0 #eebba6 #3a1c12 #d99e86 #a2644f #5b3226 #ffffff', '#2f1a14 #502c21 #fcf1ec #704132 #49281e #1d100c #f9e7e0'],
      ['#d5e4f4 #a9c5e4 #14294a #8fb0d6 #4f76a6 #24436c #ffffff', '#132338 #203b5f #eef4fb #31527d #1d3656 #0c1523 #e1ebf6'],
      ['#dbead6 #b0cfaa #18331a #93b98c #557f50 #28492a #ffffff', '#152616 #234025 #f1f7ef #365935 #203a22 #0d170d #e3eee1'],
      ['#e5dbf3 #c3b0e0 #2a1c49 #ab96d0 #6f5a9c #3b2c62 #ffffff', '#1f1733 #342756 #f5f1fa #4b3a73 #2f234e #130e1f #eae3f4'],
    ],
    places: ['plain'] },
};
// Real paintings, for the theme of that name. All are from the Smithsonian American Art Museum, which gives each of them away under CC0:
// free for any use, also in an app that costs money. Check that mark ("Usage: CC0") before adding one. The pictures are data/art/<name>.webp.
// x is the part a narrow screen shows and y the part a wide one does, in percent. link is the number of its page at the museum. The colours are taken from the painting itself, in the
// order of LOOKS: the sky is that at its top edge, made lighter or darker where words could not be read on it.
const ART = {
  cotopaxi: { times: 'day', x: 35, title: 'Cotopaxi', by: 'Frederic Edwin Church', year: '1855', link: 4807,
    colors: ['#8da2b5 #8da2b5 #1a181a #959392 #9d8b7c #4e3d27 #f7edda', '#394149 #394149 #f8f2e5 #525150 #564c44 #2b2215 #eee4d0'] },
  yosemite: { times: 'day', x: 62, y: 28, title: 'Gates of the Yosemite', by: 'Albert Bierstadt', year: 'about 1882', link: 75432,
    colors: ['#b4b5a5 #b4b5a5 #1c1b1d #897e6d #6c5a47 #4f4632 #f3ead6', '#42423c #42423c #faf3e4 #4b463c #3b3227 #2b261c #e6dbc7'] },
  cathedral: { times: 'day', x: 35, y: 22, title: 'Cathedral Rocks, Yosemite Valley', by: 'Albert Bierstadt', year: 'about 1872', link: 75433,
    colors: ['#b5b198 #b5b198 #171618 #7e745e #5a4b37 #392e17 #f2e8d4', '#424137 #424137 #fbf3e3 #464034 #32291e #1f190d #e3d9c5'] },
  seconnet: { times: 'day', x: 70, title: 'Seconnet Point, Rhode Island', by: 'Worthington Whittredge', year: 'about 1880', link: 27661,
    colors: ['#a1a9a7 #a1a9a7 #221e1b #94917e #9c9173 #54441f #f7eed9', '#3e4140 #3e4140 #f8f1e3 #515045 #56503f #2e2511 #eee5cf'] },
  castlerock: { times: 'day', x: 62, title: 'Castle Rock, Marblehead', by: 'Alfred Thompson Bricher', year: '1878', link: 2777,
    colors: ['#dbddcf #dbddcf #1a1a1d #79796e #38372e #4d4a3a #efe7d4', '#41423e #41423e #fdf5e6 #43433d #1f1e19 #2a2920 #ddd5c3'] },
  alaska: { times: 'day', x: 72, y: 35, title: 'Alaskan Coast Range', by: 'Albert Bierstadt', year: 'about 1889', link: 2058,
    colors: ['#ada9a2 #ada9a2 #212026 #857e7a #6c6462 #464549 #f3ead8', '#43413e #43413e #faf2e4 #494543 #3b3736 #272628 #e6ddcc'] },
  misty: { times: 'morning day', x: 40, title: 'Misty May Morn', by: 'John Henry Twachtman', year: '1899', link: 24346,
    colors: ['#a3aea0 #a3aea0 #242526 #929c8e #8c9587 #454b3c #f6eedb', '#3f433d #3f433d #f9f2e3 #50564e #4d524a #262921 #ebe5d2'] },
  sierras: { times: 'morning', x: 62, y: 18, title: 'Sunrise in the Sierras', by: 'Albert Bierstadt', year: 'about 1872', link: 2061,
    colors: ['#555256 #555256 #f5eddf #433e42 #352e32 #2a2629 #efe6d4', '#2f2d30 #2f2d30 #f5eddf #252224 #1d191c #171517 #dcd4c4'] },
  haze: { times: 'morning day', x: 55, title: 'Morning Haze', by: 'Leonard Ochtman', year: '1909', link: 18938,
    colors: ['#eeddbb #eeddbb #2d2c2e #c0b2a7 #a1969a #4f4b43 #f7eedc', '#474238 #474238 #fef5e5 #69625c #595255 #2c2925 #efe5d6'] },
  summer: { times: 'morning day', x: 45, y: 35, title: 'A Morning in Summer', by: 'Leonard Ochtman', year: '1922', link: 18939,
    colors: ['#c6bdb0 #c6bdb0 #1e1d20 #928e8f #706f79 #4f463a #f4ebda', '#45423d #45423d #fcf4e5 #514e4f #3e3d43 #2b2720 #e6dfd0'] },
  october: { times: 'morning', x: 60, y: 35, title: 'October Morning', by: 'Frank A. Bicknell', year: 'about 1910', link: 2016,
    colors: ['#c8b6ba #c8b6ba #252228 #c1abaa #bca3a0 #52474b #faefdd', '#453f40 #453f40 #fcf3e5 #6a5e5e #675a58 #2d2729 #f3e8d7'] },
  cloud: { times: 'evening', x: 30, title: 'Sunset Cloud, Green River, Wyoming', by: 'Thomas Moran', year: '1917', link: 110308,
    colors: ['#56413f #56413f #f5ecde #6a4739 #774b35 #443829 #f4e8d4', '#2f2423 #2f2423 #f5ecde #3a271f #41291d #251f17 #e8d9c4'] },
  whiteface: { times: 'evening', x: 66, y: 45, title: 'Whiteface Mountain from Lake Placid', by: 'Sanford Robinson Gifford', year: '1866', link: 9005,
    colors: ['#ca9f82 #ca9f82 #1b171a #7f5947 #4d2a20 #553329 #f1e6d2', '#4e3d32 #4e3d32 #fcf2e2 #463127 #2a1712 #2f1c17 #e0d3c1'] },
  winter: { times: 'evening', x: 30, title: 'Winter Sunset', by: 'Birge Harrison', year: 'about 1890', link: 9980,
    colors: ['#b8a397 #b8a397 #222124 #86776c #6f6860 #4d463e #f3ebd8', '#473f3a #473f3a #faf1e2 #4a423c #3d3935 #2a2622 #e6decc'] },
  forest: { times: 'evening', x: 55, y: 40, title: 'Edge of the Forest, Twilight', by: 'Charles H. Davis', year: 'about 1890', link: 6302,
    colors: ['#b9948f #b9948f #16151a #745c57 #463631 #2f2627 #f0e7d4', '#4b3c3a #4b3c3a #fbf1e3 #403230 #261e1b #1a1515 #dfd5c4'] },
  bannister: { times: 'evening', x: 50, title: 'Sunset', by: 'Edward Mitchell Bannister', year: '1883', link: 988,
    colors: ['#6a4d1f #6a4d1f #f8eedc #755514 #694c07 #483508 #f3e8d0', '#3a2b11 #3a2b11 #f8eedc #402f0b #3a2a04 #281d04 #e5d9bc'] },
  meadows: { times: 'evening', x: 68, title: 'Jersey Meadows at Sunset', by: 'Martin Johnson Heade', year: 'about 1866', link: 122825,
    colors: ['#52543d #52543d #f6eede #66523a #6a4631 #44361f #f3e8d4', '#2d2e22 #2d2e22 #f6eede #382d20 #3a261b #251e11 #e5d8c4'] },
  aurora: { times: 'night', x: 30, title: 'Aurora Borealis', by: 'Frederic Edwin Church', year: '1865', link: 4806,
    colors: ['#4f4f4a #4f4f4a #f4eddf #50514b #51524c #46443d #f1e9d6', '#4f4f4a #4f4f4a #f4eddf #50514b #51524c #46443d #f1e9d6'] },
  limache: { times: 'night', x: 50, y: 12, title: 'Full Moon, Limache, Chile', by: 'Alfredo Helsby', year: '', link: 10251,
    colors: ['#505850 #505850 #f8f1e3 #6e7b70 #59665c #3e483d #f2ead7', '#505850 #505850 #f8f1e3 #6e7b70 #59665c #3e483d #f2ead7'] },
  harbor: { times: 'night', x: 62, title: 'Untitled (moon over a harbor)', by: 'Edward Mitchell Bannister', year: 'about 1868', link: 1043,
    colors: ['#3d382b #3d382b #f3ecdd #4a4535 #534d3b #484331 #f1e8d5', '#3d382b #3d382b #f3ecdd #4a4535 #534d3b #484331 #f1e8d5'] },
  neligh: { times: 'night', x: 48, y: 38, title: 'Night', by: 'John P. S. Neligh', year: '', link: 18226,
    colors: ['#24231e #24231e #f2eadc #312e27 #39352d #3d3b30 #efe7d4', '#24231e #24231e #f2eadc #312e27 #39352d #3d3b30 #efe7d4'] },
  silas: { times: 'night', x: 72, y: 80, title: 'Great Silas at Night', by: 'Robert C. Minor', year: '1890', link: 17524,
    colors: ['#535742 #535742 #f8f1e0 #535943 #2f3528 #252c21 #eee7d3', '#535742 #535742 #f8f1e0 #535943 #2f3528 #252c21 #eee7d3'] },
  ryder: { times: 'night', x: 62, y: 70, title: 'Moonlight', by: 'Albert Pinkham Ryder', year: '1887', link: 21453,
    colors: ['#54573b #54573b #f8f0e0 #868a5d #878b5e #383725 #f5edd7', '#54573b #54573b #f8f0e0 #868a5d #878b5e #383725 #f5edd7'] },
};
LOOKS.paintings = { name: 'Paintings', colors: Object.values(ART).map(a => a.colors), places: Object.fromEntries(Object.keys(ART).map((k, i) => [k, [i]])),
  times: Object.fromEntries(['morning', 'day', 'evening', 'night'].map(t => [t, Object.values(ART).flatMap((a, i) => a.times.split(' ').includes(t) ? [i] : [])])) };
// Sunrise colours in the morning, bright ones by day, warm ones in the evening. At night every card is dark, with stars.
const partOfDay = (d = new Date()) => { const h = d.getHours(); return h < 5 || h >= 21 ? 'night' : h < 10 ? 'morning' : h < 17 ? 'day' : 'evening'; };
let look = 'landscapes';
try { const l = localStorage.getItem('manna-look'); if (Object.hasOwn(LOOKS, l)) look = l; } catch {}
// One background for every card, if the person picked one in Settings: { theme, place, hue, seed }.
let oneBg = null;
const knownStill = s => !!s && Object.hasOwn(LOOKS, s.theme) && !!LOOKS[s.theme].colors[s.hue] && (Array.isArray(LOOKS[s.theme].places) ? LOOKS[s.theme].places.includes(s.place) : Object.hasOwn(LOOKS[s.theme].places, s.place));
function setStill(s) {
  oneBg = knownStill(s) ? { theme: s.theme, place: s.place, hue: +s.hue, seed: 11 } : null;
  try { oneBg ? localStorage.setItem('manna-still', JSON.stringify(oneBg)) : localStorage.removeItem('manna-still'); } catch {}
}
try { const s = JSON.parse(localStorage.getItem('manna-still')); if (knownStill(s) && s.theme === look) oneBg = s; } catch {}
const stillBackdrop = theme => oneBg?.theme === theme && { place: oneBg.place, hue: oneBg.hue, seed: oneBg.seed };
const isDark = () => document.documentElement.dataset.mode === 'dark';

// A colour between two others, k of the way from the first.
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, k) => '#' + rgb(a).map((x, i) => Math.round(x * (1 - k) + rgb(b)[i] * k).toString(16).padStart(2, '0')).join('');

// The colours of a backdrop { place, hue, seed, time, daily }. room is the colour around a video.
function sceneFor(b, theme = look) {
  const night = isDark() || b.time === 'night', [sky, low, ink, far, mid, near, orb] = LOOKS[theme].colors[b.hue][night ? 1 : 0].split(' ');
  return { sky, low, ink, far, mid, near, orb, room: night ? mix(near, far, .8) : near };
}
// How different two backdrops look, on a card with a picture and around a video.
const apart = (a, b, theme = look) => {
  const [x, y] = [a, b].map(i => sceneFor(i, theme)), far = k => Math.hypot(...rgb(x[k]).map((v, i) => v - rgb(y[k])[i]));
  return Math.min((far('sky') + far('low')) / (isDark() || a.time === 'night' ? 1 : 2), far('room') * 1.5);
};
// Every place with the colours that suit it at this time of day.
function backdrops(theme, time) {
  const { colors, places, times } = LOOKS[theme], fits = hue => times[time]?.includes(hue) ?? true;  // at night all do, except paintings, which have their own
  return (Array.isArray(places) ? places.flatMap(place => colors.map((_, hue) => ({ place, hue, time }))) : Object.entries(places).flatMap(([place, hues]) => hues.map(hue => ({ place, hue, time })))).filter(b => fits(b.hue));
}
// A backdrop for the next card: other colours than the last card, and a place and colours not seen for a while.
function backdrop(before = [], theme = look, time = partOfDay()) {
  if (stillBackdrop(theme)) return stillBackdrop(theme);
  const last = before.at(-1), used = before.slice(-4);
  let list = backdrops(theme, time);
  for (const test of [b => !last || b.hue !== last.hue, b => !last || theme === 'paintings' || apart(b, last, theme) > 38, b => !last || b.place !== last.place, b => used.every(u => u.hue !== b.hue), b => used.slice(-3).every(u => u.place !== b.place)])
    if (list.some(test)) list = list.filter(test);
  return { ...list[Math.floor(Math.random() * list.length)], seed: Math.floor(Math.random() * 2 ** 32) };
}
// The backdrop of the day's verse, the same all day. drawScene gives it rays of light. Real art can take its place here.
function dayBackdrop(day, theme = look, time = partOfDay()) {
  if (stillBackdrop(theme)) return stillBackdrop(theme);
  const list = backdrops(theme, time), n = Math.round(Date.parse(day) / 864e5);
  return { ...list[n * 389 % list.length], seed: n * 7919, daily: day };
}

// Draws a backdrop. shape is the width of the place it goes in, divided by the height.
function drawScene(b, theme = look, shape = innerWidth / (innerHeight * .36)) {
  if (theme === 'paintings') return `<div class="scene art" aria-hidden="true"><img src="data/art/${b.place}.webp" alt="" decoding="async" style="object-position:${ART[b.place].x}% ${ART[b.place].y ?? 50}%"${isDark() && ART[b.place].times !== 'night' ? ' class="dim"' : ''}></div>`;
  const c = sceneFor(b, theme), { place } = b, night = c.ink > '#888888';
  let seed = b.seed;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  rnd(); rnd();
  const H = 400, W = Math.round(Math.max(440, Math.min(2400, H * shape)));  // match the card, so nothing is cropped
  let line = [];  // the hill drawn last, for things that stand on it
  const ridge = (base, amp, n, fill, sharp) => {
    const p = Array.from({ length: n + 1 }, (_, i) => [i * W / n, base - amp * (i % 2 ? .55 + rnd() * .45 : rnd() * .45)]);
    line = p;
    let d = `M0 ${H}L0 ${p[0][1]}`;
    for (let i = 1; i <= n; i++) {
      const [x0, y0] = p[i - 1], [x, y] = p[i], m = (x0 + x) / 2;
      d += sharp ? `L${x} ${y}` : `C${m} ${y0} ${m} ${y} ${x} ${y}`;
    }
    return `<path d="${d}L${W} ${H}Z" fill="${fill}"/>`;
  };
  const ground = x => {  // how high the last hill is at x
    const i = Math.min(line.length - 1, Math.max(1, Math.ceil(x * (line.length - 1) / W))), [x0, y0] = line[i - 1], [x1, y1] = line[i];
    let a = 0, b = 1, t = .5;
    for (let k = 0; k < 14; k++, t = (a + b) / 2) (1.5 * t * (1 - t) + t ** 3 < (x - x0) / (x1 - x0) ? a = t : b = t);
    return y0 + (y1 - y0) * (3 * t * t - 2 * t ** 3);
  };
  // The sun or the moon: high, low and large, or a crescent at night. By day and by night the same numbers are drawn,
  // and stars have their own, so that a backdrop is the same picture in light and dark mode.
  const [large, side, up, wide, thin] = [rnd() < ({ morning: .7, day: .1, evening: .7 }[b.time] ?? .3), rnd(), rnd(), rnd(), rnd() < .5], big = !night && large, crescent = night && thin;
  const ox = W * (.2 + side * .5), oy = night ? 50 + up * 40 : big ? 165 : 95 + up * 45, r = night ? 28 + wide * 10 : big ? 84 : 44 + wide * 18;
  const sun = `<g class="sun"><circle cx="${ox}" cy="${oy}" r="${r * (big ? 1.5 : 1.9)}" fill="${c.orb}" opacity=".22"/>${crescent
    ? `<path d="M${ox + r * .5} ${oy - r * .87}A${r} ${r} 0 1 0 ${ox + r * .87} ${oy + r * .5}A${r * .82} ${r * .82} 0 0 1 ${ox + r * .5} ${oy - r * .87}Z" fill="${c.orb}"/>` : `<circle cx="${ox}" cy="${oy}" r="${r}" fill="${c.orb}"/>`}</g>`;
  const stars = (low = 210, every = 26) => {
    const at = seed, s = `<g fill="${c.orb}">${Array.from({ length: Math.ceil(W / every) }, () => `<circle cx="${rnd() * W}" cy="${rnd() * low}" r="${1 + rnd() * 1.6}" opacity="${.5 + rnd() * .5}"/>`).join('')}</g>`;
    seed = at;
    return s;
  };
  const cloud = (x, y, w, fill, op) => `<path d="M${x} ${y}h${w}a${w * .11} ${w * .11} 0 0 0 0 ${-w * .22}a${w * .17} ${w * .17} 0 0 0 ${-w * .28} ${-w * .12}a${w * .2} ${w * .2} 0 0 0 ${-w * .39} ${w * .06}a${w * .14} ${w * .14} 0 0 0 ${-w * .33} ${w * .28}Z" fill="${fill}" opacity="${op}"/>`;
  const clouds = (n, top = 60, deep = 100) => Array.from({ length: n }, (_, i) => cloud((i + rnd() * .7) * W / n, top + rnd() * deep, 70 + rnd() * 80, night ? c.far : c.orb, night ? .6 : .55)).join('');
  const along = (from, gap, spread, draw) => { let s = ''; for (let x = from + rnd() * gap; x < W; x += gap + rnd() * spread) s += draw(x, ground(x)); return s; };
  const pine = (x, y, h, fill) => { const w = h * .3; return `<path d="M${x} ${y - h}l${w * .6} ${h * .36}h${-w * .25}l${w * .5} ${h * .34}h${-w * .3}l${w * .5} ${h * .3}h${-w * 2.1}l${w * .5} ${-h * .3}h${-w * .3}l${w * .5} ${-h * .34}h${-w * .25}Z" fill="${fill}"/>`; };
  const pines = (gap, spread, h, fill) => along(0, gap, spread, (x, y) => pine(x, y + 10, h + rnd() * h * .8, fill));
  const glitter = (y, n, w) => { let s = ''; for (let i = 0; i < n; i++) { const v = w - i * w * .07 + rnd() * 40; s += `<rect x="${ox - v / 2 + (rnd() - .5) * 28}" y="${y + i * 14}" width="${v}" height="4" rx="2" fill="${c.orb}" opacity="${.75 - i * .06}"/>`; } return s; };
  const sea = (y, fill) => `<path d="M0 ${y}H${W}V${H}H0Z" fill="${fill}"/>`;
  const waves = (y, w, h, fill) => {
    let d = `M${-w * rnd()} ${y}`;
    for (let x = -w; x < W + w * 2; x += w) d += `q${w * .25} ${-h} ${w * .5} 0t${w * .5} 0`;
    return `<path d="${d}V${H}H${-w}Z" fill="${fill}"/>`;
  };
  const palm = (x, y, h, lean) => {
    const tx = x + lean, ty = y - h, l = h * .5;
    return `<path d="M${x} ${y}Q${x} ${y - h * .6} ${tx} ${ty}" fill="none" stroke="${c.near}" stroke-width="${Math.max(4, h * .07)}" stroke-linecap="round"/><path fill="${c.near}" d="${[[-1, .35], [-.85, -.25], [-.25, -.6], [.4, -.55], [.95, -.15], [.95, .4]].map(([a, b]) =>
      `M${tx} ${ty}Q${tx + a * l * .45} ${ty + b * l - l * .38} ${tx + a * l} ${ty + b * l + l * .12}Q${tx + a * l * .5} ${ty + b * l * .7 - l * .05} ${tx} ${ty}Z`).join('')}"/>`;
  };
  // A stream that comes from the hills and widens towards the front.
  const stream = (top, fill) => { const x = W * (.35 + rnd() * .3), k = rnd() < .5 ? 1 : -1, q = Math.min(W * .16, 130) * k; return `<path d="M${x} ${top}C${x + q} ${top + 30} ${x + q * 1.1} ${top + 45} ${x + q * .2} ${top + 70}S${x - q * 1.5} ${top + 110} ${x - q * .7} ${H}H${x + q * .7 + 90 * k}C${x + q * .3} ${top + 120} ${x + q * 1.5} ${top + 90} ${x + q * 1.25} ${top + 56}C${x + q} ${top + 26} ${x + q * .5} ${top + 16} ${x} ${top}Z" fill="${fill}"/>`; };
  const lighthouse = (x, y, h) => `<path d="M${x} ${y - h * .9}l${-W} -34v80ZM${x} ${y - h * .9}l${W} -34v80Z" fill="${c.orb}" opacity="${night ? .16 : .28}"/><path d="M${x - h * .13} ${y}L${x - h * .085} ${y - h * .78}H${x + h * .085}L${x + h * .13} ${y}Z" fill="${night ? c.low : c.orb}"/><path d="M${x - h * .118} ${y - h * .22}h${h * .236}l${-h * .012} ${-h * .2}h${-h * .212}ZM${x - h * .12} ${y - h * .78}h${h * .24}v${-h * .05}h${-h * .05}v${-h * .13}l${-h * .07} ${-h * .09}l${-h * .07} ${h * .09}v${h * .13}h${-h * .05}Z" fill="${c.near}"/><rect x="${x - h * .05}" y="${y - h * .95}" width="${h * .1}" height="${h * .11}" fill="${c.orb}"/>`;

  const PLACES = {
    plain: () => '',
    // ---------- landscapes ----------
    dawn: () => sun + (rnd() < .6 ? clouds(2) : '') + ridge(250, 90, 5, c.far) + ridge(310, 80, 4, c.mid) + ridge(380, 80, 3, c.near),
    water: () => sun + ridge(210, 90, 5, c.far) + sea(215, c.mid) + glitter(228, 9, 130) + ridge(385, 60, 3, c.near),
    peaks: () => sun + ridge(250, 170, 6, c.far, true) + ridge(310, 140, 5, c.mid, true) + ridge(380, 80, 3, c.near),
    night: () => stars(210, 20) + sun + ridge(250, 90, 5, c.far) + ridge(310, 80, 4, c.mid) + ridge(380, 80, 3, c.near) + (rnd() < .5 ? pines(30, 70, 34, c.near) : ''),
    wheat: () => {
      let s = sun + ridge(250, 90, 5, c.far) + ridge(310, 80, 4, c.mid) + ridge(380, 80, 3, c.near);
      const grain = night ? mix(c.near, c.orb, .42) : c.sky;
      for (let i = 0; i < W / 18; i++) {
        const x = i * 18 + rnd() * 10, h = 60 + rnd() * 60, t = H - h, k = (rnd() - .5) * 20;
        s += `<path d="M${x} ${H}Q${x} ${t + 30} ${x + k} ${t}" stroke="${grain}" stroke-width="2.5" fill="none"/><ellipse cx="${x + k}" cy="${t - 8}" rx="5" ry="15" fill="${grain}" transform="rotate(${k} ${x + k} ${t})"/>`;
      }
      return s;
    },
    field: () => {
      let s = sun + ridge(250, 90, 5, c.far) + ridge(310, 80, 4, c.mid);
      for (let i = 0; i < W / 110; i++) {
        const x = i * 110 + rnd() * 90, y = 262 + rnd() * 40, z = 14 + rnd() * 14;
        s += `<path d="M${x} 400V${y}" stroke="${c.near}" stroke-width="5"/><ellipse cx="${x}" cy="${y}" rx="${z}" ry="${z * 1.3}" fill="${c.near}"/>`;
      }
      return s + ridge(380, 80, 3, c.near);
    },
    forest: () => sun + ridge(230, 80, 4, c.far) + along(-10, 30, 26, (x, y) => `<ellipse cx="${x}" cy="${y}" rx="${17 + rnd() * 9}" ry="${26 + rnd() * 16}" fill="${c.far}"/>`) + ridge(300, 60, 4, c.mid)
      + along(-10, 40, 34, (x, y) => { const z = 24 + rnd() * 12; return `<path d="M${x} ${y + 12}v${-z * 1.6}" stroke="${c.near}" stroke-width="5"/><ellipse cx="${x}" cy="${y - z * 1.3}" rx="${z}" ry="${z * 1.35}" fill="${rnd() < .5 ? c.mid : mix(c.mid, c.far, .5)}"/>`; }) + ridge(385, 50, 3, c.near) + pines(60, 90, 46, c.near),
    snow: () => {
      const white = night ? mix(c.far, c.orb, .5) : mix(c.orb, c.sky, .25), shade = night ? mix(c.far, c.orb, .28) : mix(c.far, c.orb, .55);
      return sun + ridge(240, 150, 5, c.far, true) + ridge(300, 60, 4, shade) + pines(34, 60, 38, c.mid) + ridge(370, 60, 3, white) + along(10, 90, 130, (x, y) => pine(x, y + 12, 70 + rnd() * 40, c.near))
        + `<g fill="${c.orb}">${Array.from({ length: Math.ceil(W / 16) }, () => `<circle cx="${rnd() * W}" cy="${rnd() * 340}" r="${1.5 + rnd() * 2.5}" opacity=".85"/>`).join('')}</g>`;
    },
    river: () => sun + clouds(2, 50, 60) + ridge(230, 110, 5, c.far) + ridge(285, 40, 4, c.mid) + stream(268, night ? c.low : mix(c.sky, c.orb, .4)) + along(0, 90, 120, (x, y) => `<g transform="translate(0 ${40 + rnd() * 50})">${pine(x, y + 6, 44 + rnd() * 30, c.near)}</g>`) + ridge(405, 40, 3, c.near),
    blossom: () => sun + ridge(260, 80, 4, c.far) + ridge(375, 60, 3, c.near) + along(20, 170, 130, (x, y) => {
      const h = 90 + rnd() * 50, z = h * .3, puffs = [[0, 0, 1.15], [-.9, .25, .85], [.9, .2, .9], [-.45, -.6, .8], [.5, -.55, .85]];
      return `<path d="M${x} ${y + 12}V${y - h * .7}M${x} ${y - h * .4}l${-z * .8} ${-z * .9}M${x} ${y - h * .45}l${z * .8} ${-z * .8}" stroke="${c.near}" stroke-width="8" stroke-linecap="round" fill="none"/>${puffs.map(([a, q, v], i) => `<circle cx="${x + a * z}" cy="${y - h * .95 + q * z}" r="${v * z}" fill="${i < 3 ? c.mid : mix(c.mid, night ? c.orb : c.low, .4)}"/>`).join('')}`;
    }) + `<g fill="${night ? c.far : c.orb}">${Array.from({ length: Math.ceil(W / 34) }, () => `<ellipse cx="${rnd() * W}" cy="${250 + rnd() * 130}" rx="4" ry="2.500" opacity=".9"/>`).join('')}</g>`,
    cliffs: () => {
      const left = rnd() < .5, w = Math.min(W * .42, 330), X = x => left ? x : W - x;
      return (night ? stars(180) : '') + sun + sea(236, c.far) + glitter(248, 6, 120) + waves(330, 150, 18, c.mid) + lighthouse(X(w * .55), 172, 118)
        + `<path d="M${X(0)} 158Q${X(w * .3)} 150 ${X(w * .72)} 172L${X(w * .8)} 206L${X(w * .74)} 236L${X(w * .92)} 290L${X(w)} ${H}H${X(0)}Z" fill="${c.near}"/>` + waves(385, 190, 20, c.near);
    },
    rows: () => {
      const vx = W * (.35 + rnd() * .3), n = 9 + Math.round(W / 160), stripe = mix(c.mid, c.far, .5);
      let s = sun + ridge(235, 90, 5, c.far) + sea(262, c.near);
      for (let i = -n; i < n; i++) s += `<path d="M${vx + i * 14} 262h7L${vx + i * 118 + 58} ${H}H${vx + i * 118}Z" fill="${i % 2 ? stripe : c.mid}"/>`;
      return s + Array.from({ length: Math.ceil(W / 190) }, (_, i) => { const x = (i + rnd()) * 190, z = 11 + rnd() * 9; return `<ellipse cx="${x}" cy="${256 - z * .8}" rx="${z * 1.25}" ry="${z}" fill="${c.near}"/>`; }).join('');
    },
    clouds: () => {
      const bank = (y, z, fill) => { let d = `M-60 ${H}V${y}`; for (let x = -60; x < W + 60;) { const w = z * (.8 + rnd() * .9); d += `a${w / 2} ${w / 2 * (.7 + rnd() * .4)} 0 0 1 ${w} 0`; x += w; } return `<path d="${d}V${H}Z" fill="${fill}"/>`; };
      return (night ? stars(200) : '') + sun + bank(250, 130, mix(c.far, c.orb, night ? .1 : .45)) + ridge(280, 130, 3, c.mid, true) + bank(310, 150, mix(c.far, c.orb, night ? .2 : .7)) + bank(362, 180, night ? mix(c.mid, c.near, .4) : c.orb) + (night ? '' : `<path d="M0 392H${W}V${H}H0Z" fill="${c.near}"/>`);
    },
    // ---------- desert ----------
    mesas: () => {
      let s = sun;
      for (let x = -40 + rnd() * 60; x < W; x += 210 + rnd() * 150) {  // flat rocks far away
        const w = 90 + rnd() * 90, t = 150 + rnd() * 50;
        s += `<path d="M${x} 300L${x + 16} ${t + 34}H${x + 26}L${x + 32} ${t}H${x + w}L${x + w + 8} ${t + 34}H${x + w + 18}L${x + w + 36} 300Z" fill="${c.far}"/>`;
      }
      return s + ridge(290, 60, 4, c.mid) + PLACES.cactus() + ridge(385, 70, 3, c.near);
    },
    cactus: () => along(40, 170, 190, (x, y0) => {
      const y = y0 + 14, h = 58 + rnd() * 46, a = h * .45, k = rnd() < .5 ? 1 : -1;
      return `<path d="M${x} ${y}V${y - h}M${x} ${y - a * .7}h${18 * k}v${-a * .8}M${x} ${y - a * 1.1}h${-16 * k}v${-a * .6}" fill="none" stroke="${c.near}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`;
    }),
    dunes: () => {
      let s = (night ? stars(170) : '') + sun;
      for (const [y, h, n, light, shade] of [[270, 90, 3, c.far, mix(c.far, c.mid, .6)], [335, 90, 2, c.mid, mix(c.mid, c.near, .55)], [400, 80, 2, mix(c.mid, c.near, .7), c.near]]) for (let i = -1; i < n + 1; i++) {
        const w = W / n, x = (i + .2 + rnd() * .3) * w, t = y - h * (.7 + rnd() * .3), q = w * (.85 + rnd() * .3);  // each dune has a side in the light and one in the shade
        s += `<path d="M${x - q} ${H}V${y + 30}Q${x - q * .4} ${y + 10} ${x} ${t}Q${x + q * .5} ${y} ${x + q} ${y + 30}V${H}Z" fill="${light}"/><path d="M${x} ${t}Q${x + q * .12} ${y - h * .2} ${x - q * .1} ${y + 20}T${x + q * .1} ${H}H${x + q}V${y + 30}Q${x + q * .5} ${y} ${x} ${t}Z" fill="${shade}"/>`;
      }
      return s;
    },
    arch: () => {
      const x = W * (.3 + rnd() * .35), w = 130 + rnd() * 30;
      return sun + ridge(280, 60, 5, c.far) + `<path d="M${x - w} 370Q${x - w * .95} 200 ${x - w * .5} 150Q${x} 112 ${x + w * .55} 156Q${x + w * .98} 210 ${x + w * 1.05} 370H${x + w * .62}Q${x + w * .55} 240 ${x + w * .2} 214Q${x - w * .2} 196 ${x - w * .42} 250Q${x - w * .5} 300 ${x - w * .5} 370Z" fill="${c.mid}"/>` + ridge(365, 50, 4, mix(c.mid, c.near, .5)) + PLACES.cactus() + ridge(392, 40, 3, c.near);
    },
    oasis: () => {
      const x = W * (.35 + rnd() * .3);
      return sun + ridge(270, 80, 3, c.far) + ridge(320, 50, 3, c.mid) + `<ellipse cx="${x}" cy="352" rx="${Math.min(W * .4, 260)}" ry="24" fill="${night ? c.low : mix(c.sky, c.orb, .3)}"/><ellipse cx="${x}" cy="356" rx="${Math.min(W * .3, 190)}" ry="13" fill="${c.orb}" opacity=".5"/>`
        + [[-190, 100, -18], [-150, 135, 22], [150, 150, -26], [196, 110, 18]].map(([a, h, l]) => palm(x + a + rnd() * 16, 356 + rnd() * 10, h + rnd() * 20, l)).join('') + ridge(400, 42, 3, c.near);
    },
    canyon: () => {
      const wall = (k, w, fill, t) => { const X = x => k ? W - x : x; return `<path d="M${X(0)} ${t}H${X(w * .62)}L${X(w * .68)} ${t + 40}H${X(w * .8)}L${X(w * .85)} ${t + 96}H${X(w * .95)}L${X(w)} ${H}H${X(0)}Z" fill="${fill}"/><path d="M${X(0)} ${t + 24}H${X(w * .655)}M${X(0)} ${t + 62}H${X(w * .8)}M${X(0)} ${t + 112}H${X(w * .87)}" stroke="${c.near}" stroke-width="5" opacity=".35"/>`; };
      const w = Math.min(W * .5, 520);
      return sun + ridge(300, 60, 4, c.far) + wall(0, w * .95, c.far, 150 + rnd() * 30) + wall(1, w * .9, c.far, 140 + rnd() * 40) + wall(0, w * .62, c.mid, 190 + rnd() * 30) + wall(1, w * .66, c.mid, 200 + rnd() * 30) + ridge(388, 40, 4, c.near) + PLACES.cactus();
    },
    // ---------- mountain ----------
    chain: (base, tall, gap, fill, snow) => {
      let out = '';
      for (let x = -gap * rnd(); x < W + gap * .6; x += gap * (.75 + rnd() * .5)) {
        const h = tall * (.65 + rnd() * .35), w = h * .95, t = base - h, f = .3, at = (k, q) => `${x + w * k * q} ${t + h * q}`;
        out += `<path d="M${x - w} ${H}V${base}L${x} ${t}L${x + w} ${base}V${H}Z" fill="${fill}"/>`;
        if (snow) out += `<path d="M${x} ${t}L${at(1, f)}L${at(.35, f * .78)}L${at(.05, f * 1.15)}L${at(-.4, f * .8)}L${at(-1, f)}Z" fill="${c.orb}" opacity=".85"/>`;
      }
      return out;
    },
    range: () => sun + PLACES.chain(300, 220, 190, c.far, true) + PLACES.chain(350, 150, 170, c.mid) + ridge(385, 55, 3, c.near) + pines(26, 60, 40, c.near),
    lake: () => {
      const hills = PLACES.chain(250, 190, 200, c.far, true);
      return sun + `<svg y="0" width="${W}" height="252" viewBox="0 0 ${W} 252">${hills}</svg><g opacity=".45"><svg y="248" width="${W}" height="152" viewBox="0 0 ${W} 152"><g transform="matrix(1 0 0 -.6 0 150)">${hills}</g></svg></g>`.replace('<g opacity', `${sea(250, night ? c.low : mix(c.sky, c.far, .35))}<g opacity`) + glitter(262, 5, 110) + ridge(395, 46, 3, c.near) + pines(44, 90, 60, c.near);
    },
    mist: () => {
      let s = sun;
      for (let i = 0; i < 6; i++) s += ridge(210 + i * 36, 90 - i * 6, 6 - (i >> 1), mix(mix(c.low, c.far, .55), c.near, i / 5), true) + (i < 4 && !night ? `<path d="M0 ${232 + i * 36}H${W}V${256 + i * 36}H0Z" fill="${c.low}" opacity=".2"/>` : '');
      return s + pines(40, 80, 34, c.near);
    },
    valley: () => sun + clouds(2, 40, 50) + PLACES.chain(270, 210, 230, c.far, true) + ridge(300, 40, 4, c.mid) + stream(280, night ? c.low : mix(c.sky, c.orb, .4)) + along(0, 40, 60, (x, y) => `<g transform="translate(0 ${18 + rnd() * 34})">${pine(x, y + 4, 26 + rnd() * 22, c.near)}</g>`) + ridge(404, 40, 3, c.near) + pines(90, 160, 60, c.near),
    // ---------- ocean ----------
    waves: () => (night ? stars(170) : '') + sun + (rnd() > .55 ? ridge(222, 60, 4, c.far) : '') + sea(210, c.far) + glitter(220, 5, 120) + waves(290, 150, 26, c.mid) + `<g opacity=".55">${waves(325, 190, 30, c.near)}</g>` + waves(362, 230, 32, c.near),
    islands: () => {
      const x = W * (.55 + rnd() * .2), w = Math.min(W * .3, 210);
      return sun + clouds(2, 50, 70) + sea(214, c.far) + glitter(224, 6, 120) + `<path d="M${W * .02} 214q${W * .1} -46 ${W * .22} 0Z" fill="${c.mid}"/>` + `<path d="M${x - w} 318Q${x - w * .2} 256 ${x + w} 318Z" fill="${c.mid}"/>`
        + palm(x - w * .25, 292, 104, -30) + palm(x + w * .05, 288, 128, 26) + palm(x + w * .4, 298, 82, 30) + waves(326, 150, 20, mix(c.mid, c.near, .4)) + waves(368, 210, 28, c.near);
    },
    towers: () => {  // clouds that stand over a calm sea
      const tower = (x, z) => [[0, 0, 1], [-.8, .3, .7], [.85, .28, .75], [.15, -.75, .72], [-.45, -.5, .6], [1.5, .55, .45], [-1.4, .55, .48]].map(([a, b, v]) => `<circle cx="${x + a * z}" cy="${232 - z * .62 + b * z}" r="${v * z}"/>`).join('');
      return (night ? stars(150) : '') + sun + `<g fill="${night ? c.far : c.orb}" opacity="${night ? 1 : .9}">${Array.from({ length: Math.ceil(W / 330) }, (_, i) => tower((i + .2 + rnd() * .6) * 330, 34 + rnd() * 26)).join('')}</g>` + sea(232, c.mid) + glitter(244, 8, 140) + waves(372, 260, 16, c.near);
    },
    // ---------- space ----------
    saturn: () => {
      const R = 46 + rnd() * 16, py = 120, qx = ox < W * .42 ? ox + W * .4 : ox - W * .28, q = 13 + rnd() * 9, tilt = -24 + rnd() * 12;
      // Saturn, seen a little from above. The stripes and the ring are circles seen at the same angle, so their curves match.
      // The whole ring is drawn first, then the planet, then the front of the ring again.
      const flat = .27, ring = night ? mix(c.orb, c.far, .52) : c.mid, stripe = mix(c.orb, c.far, night ? .24 : .34);
      const band = (from, to, front) => [from, to].map(k => k * R).map((a, i) => `${i ? 'L' : 'M'}${i ? a : -a} 0A${a} ${a * flat} 0 0 ${front === !i ? 0 : 1} ${i ? -a : a} 0`).join('') + 'Z';
      const half = front => `<path d="${band(1.36, 1.6, front)}${band(1.67, 1.98, front)}" fill="${ring}" stroke="${ring}" stroke-width=".6"/>`;
      const belt = (top, low) => { const [w, v] = [top, low].map(y => Math.sqrt(1 - y * y) * R); return `<path d="M${-w} ${top * R}A${w} ${w * flat} 0 0 0 ${w} ${top * R}A${R} ${R} 0 0 1 ${v} ${low * R}A${v} ${v * flat} 0 0 1 ${-v} ${low * R}A${R} ${R} 0 0 1 ${-w} ${top * R}Z" fill="${stripe}"/>`; };
      return stars(290, 12) + `<g class="sun"><g transform="translate(${ox} ${py}) rotate(${tilt})">${half(false)}${half(true)}<circle r="${R}" fill="${c.orb}"/>${belt(-.78, -.6)}${belt(-.36, -.14)}${half(true)}</g></g>`
        + `<circle cx="${qx}" cy="${190 + rnd() * 30}" r="${q}" fill="${c.far}"/>` + PLACES.craters();
    },
    craters: () => ridge(320, 60, 4, c.mid) + along(20, 90, 90, (x, y) => { const w = 14 + rnd() * 16; return `<ellipse cx="${x}" cy="${y + 26 + rnd() * 10}" rx="${w}" ry="${w * .3}" fill="${c.near}" opacity=".4"/>`; }) + ridge(385, 50, 3, c.near),
    earthrise: () => {  // a large planet that comes up behind the hills
      const R = Math.min(W * .34, 230), x = W * (.35 + rnd() * .3), y = 340, id = `e${b.seed}`, land = night ? c.mid : mix(c.mid, c.far, .4);
      return stars(270, 13) + `<circle cx="${x}" cy="${y}" r="${R * 1.1}" fill="${c.orb}" opacity=".16"/><clipPath id="${id}"><circle cx="${x}" cy="${y}" r="${R}"/></clipPath><g clip-path="url(#${id})"><circle cx="${x}" cy="${y}" r="${R}" fill="${c.far}"/>${Array.from({ length: 6 }, (_, i) => `<path transform="translate(${x - R + (i % 3) * R * .75 + rnd() * 40} ${y - R + 20 + (i >> 1) * 48}) rotate(${rnd() * 40 - 20})" d="M0 30q20 -34 62 -26t70 14q-6 34 -48 32t-84 -20Z" fill="${land}"/>`).join('')}${Array.from({ length: 4 }, (_, i) => `<rect x="${x - R + rnd() * R * 1.3}" y="${y - R + 26 + i * 34}" width="${60 + rnd() * 80}" height="9" rx="4.500" fill="${c.orb}" opacity=".7"/>`).join('')}</g>` + PLACES.craters();
    },
    comet: () => {
      const x = W * (.2 + rnd() * .2), y = 170 + rnd() * 50, l = Math.min(W * .55, 420), px = W * (.68 + rnd() * .15);
      return stars(290, 12) + `<g fill="${c.orb}" transform="translate(${x} ${y}) rotate(-24)"><path d="M0 -17Q${l * .5} -22 ${l} -5Q${l * .5} 24 0 17Z" opacity=".25"/><path d="M0 -10Q${l * .35} -11 ${l * .66} 2Q${l * .3} 14 0 10Z" opacity=".5"/><circle r="17"/></g><circle cx="${px}" cy="${205 + rnd() * 30}" r="${24 + rnd() * 12}" fill="${c.far}"/><circle cx="${px + 46}" cy="${180 + rnd() * 20}" r="8" fill="${c.mid}"/>` + PLACES.craters();
    },
    galaxy: () => {
      const x = W * (.35 + rnd() * .3), z = Math.min(W * .3, 170), dots = Array.from({ length: 130 }, (_, i) => { const t = i / 130 * 7.4, k = t / 7.4, a = t + (i % 2 ? Math.PI : 0); return `<circle cx="${Math.cos(a) * z * k + (rnd() - .5) * 20 * k}" cy="${(Math.sin(a) * z * k + (rnd() - .5) * 20 * k) * .42}" r="${1.4 + rnd() * 2.6 * (1.2 - k)}" opacity="${1 - k * .55}"/>`; }).join('');
      return stars(290, 14) + `<g fill="${night ? c.orb : c.mid}" transform="translate(${x} 150) rotate(${-24 + rnd() * 14})"><ellipse rx="${z * 1.05}" ry="${z * .44}" opacity=".12"/><ellipse rx="${z * .62}" ry="${z * .27}" opacity=".18"/>${dots}<ellipse rx="${z * .17}" ry="${z * .11}"/></g>` + PLACES.craters();
    },
  };
  const picture = PLACES[place](), sunny = picture.includes('class="sun"'), [x, y] = sunny ? [ox, place === 'saturn' ? 120 : oy] : [W / 2, 320];
  // A sky full of stars at night, up to the top of the card. Basic has no drawing.
  const sky = b.time === 'night' && place !== 'plain' ? `<g fill="${c.orb}">${Array.from({ length: Math.ceil(W / 10) }, () => `<circle cx="${rnd() * W}" cy="${rnd() * 900 - 700}" r="${.8 + rnd() * 1.4}" opacity="${.35 + rnd() * .5}"/>`).join('')}</g>` : '';
  const rays = !b.daily ? '' : place === 'plain' ? `<radialGradient id="glow"><stop stop-color="${c.orb}" stop-opacity=".55"/><stop offset="1" stop-color="${c.orb}" stop-opacity="0"/></radialGradient><circle cx="${W / 2}" cy="60" r="420" fill="url(#glow)"/>`
    : `<g fill="${c.orb}" opacity="${night ? .07 : .2}">${Array.from({ length: 16 }, (_, i) => { const a = (i + .5) * Math.PI / 8, v = i % 2 ? .07 : .12, near = night ? 90 : 0; return `<path d="M${x + Math.cos(a - v) * near} ${y + Math.sin(a - v) * near}L${x + Math.cos(a + v) * near} ${y + Math.sin(a + v) * near}L${x + Math.cos(a + v) * 1600} ${y + Math.sin(a + v) * 1600}L${x + Math.cos(a - v) * 1600} ${y + Math.sin(a - v) * 1600}Z"/>`; }).join('')}</g>`;
  return `<svg class="scene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${sky}${rays}${picture}</svg>`;
}
if (typeof module !== 'undefined') module.exports = { setStill, ART, partOfDay, dayBackdrop, LOOKS, sceneFor, backdrop, apart, drawScene };
