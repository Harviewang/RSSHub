import InvalidParameterError from '@/errors/types/invalid-parameter';
import { htmlPolicyFeed } from '@/routes/gov/policy-utils';
import type { Route } from '@/types';

const columns = {
    tztg: { name: '通知通告', link: 'https://fgw.beijing.gov.cn/gzdt/tztg/' },
    zcwj: { name: '政策文件', link: 'https://fgw.beijing.gov.cn/fgwzwgk/2024zcwj/' },
};

export const route: Route = {
    path: '/fgw/:category',
    categories: ['government'],
    example: '/gov/beijing/fgw/tztg',
    name: '发展和改革委员会 - 通知通告与政策文件',
    parameters: {
        category: {
            description: '栏目',
            options: [
                { value: 'tztg', label: '通知通告' },
                { value: 'zcwj', label: '政策文件' },
            ],
        },
    },
    maintainers: [],
    handler(ctx) {
        const category = ctx.req.param('category');
        if (!category || !Object.hasOwn(columns, category)) {
            throw new InvalidParameterError('Unknown column. Use tztg or zcwj.');
        }
        const column = columns[category as keyof typeof columns];
        return htmlPolicyFeed(ctx, {
            title: `北京市发展和改革委员会 - ${column.name}`,
            link: column.link,
            rows: 'ul.list li',
            content: ['.xl_content'],
            pageSize: 15,
        });
    },
};
