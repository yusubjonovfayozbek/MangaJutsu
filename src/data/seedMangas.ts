import type { MangaSeries } from '../types/manga';
import { DEFAULT_MANGANINJA_PARAMS } from '../types/manga';

import coverBlade from '../assets/images/manga_cover_blade_1796037269774.jpg';
import pageBlade1 from '../assets/images/manga_page_blade_1_1796037270694.jpg';
import pageBlade2 from '../assets/images/manga_page_blade_2_1796037271612.jpg';
import pageBlade3 from '../assets/images/manga_page_blade_3_1796037271707.jpg';
import coverSky from '../assets/images/manga_cover_sky_1796037273401.jpg';
import pageSky1 from '../assets/images/manga_page_sky_1_1796037274380.jpg';

export function createSeedMangas(): MangaSeries[] {
  const now = Date.now();

  return [
    {
      id: 'sample-crimson-tokyo',
      title: 'Bo‘ron Shahri: Qizil Qilich',
      author: 'Kenji Takahashi',
      genre: 'Сёнэн · Экшен',
      description:
        "Yomg'irli tungi Tokio tomlarida qadimiy qilich san'atini himoya qiluvchi yosh samurayning hikoyasi. Referens rasmi yordamida avtomatik ranglanadi.",
      coverUrl: coverBlade,
      referenceUrl: coverBlade,
      params: {
        ...DEFAULT_MANGANINJA_PARAMS,
        style: 'reference',
        isLineart: true,
        guidanceScaleRef: 11,
      },
      chapters: [
        {
          id: 'ch-blade-1',
          number: 1,
          title: "1-bob: Yomg'ir ostidagi qasam",
          createdAt: now - 3600_000,
          lastReadPageIndex: 0,
          pages: [
            {
              id: 'p-blade-1',
              index: 0,
              name: '01_bo_ron_tom.jpg',
              originalUrl: pageBlade1,
              status: 'pending',
            },
            {
              id: 'p-blade-2',
              index: 1,
              name: '02_qilich_zarbasi.jpg',
              originalUrl: pageBlade2,
              status: 'pending',
            },
            {
              id: 'p-blade-3',
              index: 2,
              name: '03_ibodatxona_dueli.jpg',
              originalUrl: pageBlade3,
              status: 'pending',
            },
          ],
        },
      ],
      createdAt: now - 3600_000,
      updatedAt: now - 1000,
      isSample: true,
    },
    {
      id: 'sample-sky-navigator',
      title: 'Aetherport: Bulutlar Yo‘lboshchisi',
      author: 'Hana Morimoto',
      genre: 'Приключения · Научная фантастика',
      description:
        "Osmonda suzuvchi orollar va havo kemalari dunyosida yo'qolgan xaritani izlayotgan yosh uchuvchi qizning sayohati.",
      coverUrl: coverSky,
      referenceUrl: coverSky,
      params: {
        ...DEFAULT_MANGANINJA_PARAMS,
        style: 'ghibli',
        isLineart: true,
        guidanceScaleRef: 10,
      },
      chapters: [
        {
          id: 'ch-sky-1',
          number: 1,
          title: '1-bob: 7-bandargohdan parvoz',
          createdAt: now - 7200_000,
          lastReadPageIndex: 0,
          pages: [
            {
              id: 'p-sky-1',
              index: 0,
              name: '01_aetherport_bandargoh.jpg',
              originalUrl: pageSky1,
              status: 'pending',
            },
          ],
        },
      ],
      createdAt: now - 7200_000,
      updatedAt: now - 2000,
      isSample: true,
    },
    {
      id: 'sample-manganinja-classic',
      title: 'MangaNinja Test To‘plami',
      author: 'MangaNinja Demo',
      genre: 'Экшен · Сверхъестественное',
      description:
        "Asl MangaNinja loyihasining o'zidan olingan chizma va referens namunasi — Nuqtali studiyada rang ko'chirishni sinab ko'rish uchun.",
      coverUrl: '/samples/manganinja_ref_yuji.png',
      referenceUrl: '/samples/manganinja_ref_yuji.png',
      params: {
        ...DEFAULT_MANGANINJA_PARAMS,
        style: 'reference',
        isLineart: true,
        guidanceScaleRef: 12,
        guidanceScalePoint: 16,
      },
      chapters: [
        {
          id: 'ch-mn-1',
          number: 1,
          title: '1-bob: Chizma va referens namunasi',
          createdAt: now - 9000_000,
          lastReadPageIndex: 0,
          pages: [
            {
              id: 'p-mn-1',
              index: 0,
              name: 'hz0_lineart.png',
              originalUrl: '/samples/manganinja_lineart_yuji.png',
              status: 'pending',
              points: [
                {
                  id: 'seed-pt-1',
                  refX: 0.56,
                  refY: 0.16,
                  targetX: 0.52,
                  targetY: 0.18,
                  sampledHex: '#DDA1A4',
                },
                {
                  id: 'seed-pt-2',
                  refX: 0.72,
                  refY: 0.44,
                  targetX: 0.55,
                  targetY: 0.48,
                  sampledHex: '#F9E1BE',
                },
                {
                  id: 'seed-pt-3',
                  refX: 0.4,
                  refY: 0.82,
                  targetX: 0.42,
                  targetY: 0.86,
                  sampledHex: '#CB1928',
                },
              ],
            },
          ],
        },
      ],
      createdAt: now - 9000_000,
      updatedAt: now - 3000,
      isSample: true,
    },
  ];
}
