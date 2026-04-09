# FreeWim PC 管理端

基于 React + TypeScript + Tailwind CSS + shadcn/ui 重构的 PC 端管理系统

## 技术栈

- **框架**: React 18 + TypeScript
- **构建**: Vite 5
- **样式**: Tailwind CSS 3
- **UI组件**: shadcn/ui 风格组件
- **动画**: Framer Motion 11
- **图标**: Lucide React
- **路由**: React Router DOM 6
- **状态管理**: Zustand

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 启动开发服务器

```bash
npm run dev
```

访问 http://localhost:3000

### 3. 构建生产版本

```bash
npm run build
```

## 项目结构

```
pc-admin/
├── src/
│   ├── components/
│   │   └── ui/              # shadcn/ui 风格基础组件
│   │       ├── button.tsx
│   │       ├── card.tsx
│   │       ├── input.tsx
│   │       ├── select.tsx
│   │       ├── badge.tsx
│   │       ├── table.tsx
│   │       ├── loading.tsx
│   │       └── empty-state.tsx
│   ├── layouts/
│   │   └── MainLayout.tsx   # 主布局组件
│   ├── pages/              # 页面组件
│   ├── api/                # API 请求封装
│   ├── hooks/              # 自定义 Hooks
│   ├── stores/             # Zustand 状态管理
│   ├── types/              # TypeScript 类型定义
│   ├── lib/
│   │   └── utils.ts        # 工具函数
│   ├── App.tsx             # 路由配置
│   ├── main.tsx            # 入口文件
│   └── index.css           # 全局样式
├── index.html
├── package.json
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

## 页面路由

| 路径 | 页面名称 |
|------|----------|
| `/` | 考勤数据总览 |
| `/work-hours` | 工时排行榜 |
| `/dayreport` | 工作报告统计 |
| `/overtime` | 加班申请查询 |
| `/leave` | 调休申请查询 |
| `/abnormal` | 考勤异常汇总 |
| `/week-overtime` | 周末加班统计 |
| `/yinuo` | 使用情况汇总 |
| `/punch-card` | 郑州打卡查询 |
| `/pmis-work-time` | PMIS工时 |

## 开发规范

### 组件开发

```tsx
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

// 使用 class-variance-authority 管理变体
import { cva, type VariantProps } from 'class-variance-authority'

const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-lg text-sm font-medium transition-all',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground',
        secondary: 'bg-secondary text-secondary-foreground',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 px-3',
      },
    },
  }
)
```

### 命名规范

- 组件文件: PascalCase (如 `UserProfile.tsx`)
- 工具函数: camelCase (如 `formatDate.ts`)
- 常量: UPPER_SNAKE_CASE
- CSS 类名: Tailwind CSS 原子类优先

## 添加新页面

1. 在 `src/pages/` 创建页面组件
2. 在 `App.tsx` 中添加路由

```tsx
// src/pages/NewPage.tsx
export function NewPage() {
  return <div>新页面</div>
}

// App.tsx
import { NewPage } from '@/pages/NewPage'

<Route path="/new-page" element={<NewPage />} />
```

## API 代理配置

开发环境通过 Vite 代理访问后端 API，配置在 `vite.config.ts`:

```ts
proxy: {
  '/api': {
    target: 'http://localhost:5299',
    changeOrigin: true,
  },
}
```

## TODO

- [ ] 实现所有页面组件
- [ ] 集成 ECharts 图表
- [ ] 添加数据看板页面
- [ ] 实现深色模式切换
- [ ] 添加权限管理
- [ ] 编写单元测试
