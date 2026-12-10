import type { Route } from '@/types';

import { newsList } from './utils';

export const route: Route = {
    path: '/cnesa/policy',
    categories: ['other'],
    example: '/newshub/cnesa/policy',
    name: '中关村储能产业技术联盟 - 政策动态',
    maintainers: ['Harviewang'],
    description: '公开政策动态首屏；当前网站每页提供 6 条，不翻页。',
    handler: (ctx) =>
        newsList(ctx, {
            title: '中关村储能产业技术联盟 - 政策动态',
            link: 'https://www.cnesa.org/information/?column_id=3',
            rows: '.policy-list',
            content: ['.article_content'],
        }),
};
