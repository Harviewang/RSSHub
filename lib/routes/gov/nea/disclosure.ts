import type { Route } from '@/types';
import { getRouteLimit } from '@/utils/route-limit';

import { neaPolicyItems } from './policy';

export const route: Route = {
    path: '/zfxxgk',
    categories: ['government'],
    example: '/gov/nea/zfxxgk',
    name: '政府信息公开 - 最新',
    maintainers: [],
    async handler(ctx) {
        // The disclosure homepage still points its iframe at a retired subdomain path.
        const listUrl = 'https://www.nea.gov.cn/webroot2014/zfxxgkml/index.htm';
        return {
            title: '国家能源局 - 政府信息公开',
            link: 'https://zfxxgk.nea.gov.cn/',
            language: 'zh-CN',
            sortItems: false,
            item: await neaPolicyItems(listUrl, Math.min(getRouteLimit(ctx, 20), 20)),
        };
    },
};
