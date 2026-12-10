import type { Route } from '@/types';

import { newsList } from './utils';

export const route: Route = {
    path: '/csg/announcements',
    categories: ['other'],
    example: '/newshub/csg/announcements',
    name: '中国南方电网 - 企业公告',
    maintainers: ['Harviewang'],
    handler: (ctx) =>
        newsList(ctx, {
            title: '中国南方电网 - 企业公告',
            link: 'https://www.csg.cn/xwzx/qygg/',
            rows: '.list-news > ul > li',
            content: ['#ArtText'],
            remove: '#video_player',
            pageSize: 20,
        }),
};
