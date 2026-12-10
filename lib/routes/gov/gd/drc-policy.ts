import { htmlPolicyFeed } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/drc/ywtz',
    categories: ['government'],
    example: '/gov/gd/drc/ywtz',
    name: '发展和改革委员会 - 业务通知',
    maintainers: [],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '广东省发展和改革委员会 - 业务通知',
            link: 'https://drc.gd.gov.cn/ywtz/index.html',
            rows: '.comlist1 li',
            content: ['#content1'],
            remove: '#xxddk',
            pageSize: 20,
        }),
};
