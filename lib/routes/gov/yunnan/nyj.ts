import { htmlPolicyFeed } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

export const route: Route = {
    path: '/nyj',
    categories: ['government'],
    example: '/gov/yunnan/nyj',
    name: '能源局 - 通知公告',
    maintainers: [],
    handler: (ctx) =>
        htmlPolicyFeed(ctx, {
            title: '云南省能源局 - 通知公告',
            link: 'https://nyj.yn.gov.cn/zfxxgk/fdzdgknr/tzgg/',
            rows: '.lzy-gov-com-list li',
            content: ['.article_content'],
            pageSize: 20,
            remove: '#playercontainer, #public-annex-downLoad',
        }),
};
