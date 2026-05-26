import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import {
  Trophy,
  SlidersHorizontal,
  BarChart3,
  Download,
  Menu,
  Zap,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  ToggleRight,
} from 'lucide-react';

const navItems = [
  { path: '/admin/events', label: '赛事管理', icon: Trophy },
  { path: '/admin/weights', label: '投票配置', icon: SlidersHorizontal },
  { path: '/admin/scoring-control', label: '打分控制', icon: ToggleRight },
  { path: '/admin/stats', label: '实时统计', icon: BarChart3 },
  { path: '/admin/export', label: '数据导出', icon: Download },
];

function NavItem({
  item,
  collapsed,
  onClick,
}: {
  item: (typeof navItems)[0];
  collapsed?: boolean;
  onClick?: () => void;
}) {
  const location = useLocation();
  const isActive = location.pathname === item.path;
  const Icon = item.icon;

  return (
    <Link
      to={item.path}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 px-3 py-3 rounded-sm transition-all duration-150 min-h-12',
        'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
        isActive && 'bg-sidebar-accent text-sidebar-accent-foreground font-medium',
        collapsed && 'justify-center px-2'
      )}
    >
      <Icon className="w-5 h-5 shrink-0" />
      {!collapsed && <span className="text-sm">{item.label}</span>}
    </Link>
  );
}

function SidebarContent({ collapsed, onClose }: { collapsed?: boolean; onClose?: () => void }) {
  return (
    <div className="flex flex-col h-full bg-sidebar">
      {/* Logo */}
      <div
        className={cn(
          'flex items-center gap-2 px-4 py-4 border-b border-sidebar-border',
          collapsed && 'justify-center px-2'
        )}
      >
        <div className="w-8 h-8 bg-primary rounded-sm flex items-center justify-center shrink-0">
          <Zap className="w-4 h-4 text-primary-foreground" />
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <p className="text-sm font-semibold text-sidebar-foreground leading-tight break-keep">AI大赛打分</p>
            <p className="text-xs text-sidebar-foreground/60 leading-tight">管理后台</p>
          </div>
        )}
        {onClose && (
          <Button variant="ghost" size="icon" className="ml-auto shrink-0 text-sidebar-foreground" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        )}
      </div>
      {/* 导航 */}
      <nav className="flex-1 px-2 py-3 space-y-1">
        {navItems.map((item) => (
          <NavItem key={item.path} item={item} collapsed={collapsed} onClick={onClose} />
        ))}
      </nav>

    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const currentNav = navItems.find((n) => location.pathname.startsWith(n.path));

  return (
    <div className="flex min-h-screen w-full bg-background">
      {/* PC侧边栏 */}
      <aside
        className={cn(
          'relative hidden md:flex flex-col shrink-0 border-r border-sidebar-border transition-all duration-200',
          collapsed ? 'w-16' : 'w-56'
        )}
      >
        <SidebarContent collapsed={collapsed} />
        {/* 折叠/展开按钮 */}
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className="absolute top-4 -right-3 flex items-center justify-center w-6 h-6 bg-card border border-border rounded-sm shadow-sm z-10 hover:bg-muted transition-colors"
        >
          {collapsed
            ? <PanelLeftOpen className="w-3 h-3 text-muted-foreground" />
            : <PanelLeftClose className="w-3 h-3 text-muted-foreground" />
          }
        </button>
      </aside>

      {/* 主内容区 */}
      <div className="flex-1 min-w-0 overflow-x-hidden flex flex-col">
        {/* 顶部栏（移动端含菜单按钮） */}
        <header className="flex items-center gap-3 px-4 py-3 bg-card border-b border-border md:hidden shrink-0">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="shrink-0">
                <Menu className="w-5 h-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-56 border-0">
              <SidebarContent />
            </SheetContent>
          </Sheet>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 bg-primary rounded-sm flex items-center justify-center shrink-0">
              <Zap className="w-3 h-3 text-primary-foreground" />
            </div>
            <span className="text-sm font-semibold truncate">AI大赛打分 · 管理后台</span>
          </div>
        </header>

        {/* PC端顶部导航提示 */}
        <header className="hidden md:flex items-center px-6 py-3 bg-card border-b border-border shrink-0">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>管理后台</span>
            {currentNav && (
              <>
                <span>/</span>
                <span className="text-foreground font-medium">{currentNav.label}</span>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
