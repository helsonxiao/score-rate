import { useState, useEffect, useCallback } from 'react';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase } from '@/db/supabase';
import { toast } from 'sonner';
import type { ScoringEvent, Project, EventType } from '@/types/index';
import { EVENT_TYPE_LABEL } from '@/types/index';
import QRCodeDataUrl from '@/components/ui/qrcodedataurl';
import { Plus, Pencil, Trash2, QrCode, Users, User, Upload } from 'lucide-react';

// 项目表单Schema
const projectSchema = z.object({
  name: z.string().min(1, '请输入项目名称'),
  number: z.string().min(1, '请输入项目编号'),
});

type ProjectFormValues = z.infer<typeof projectSchema>;

// 赛事表单Schema
const eventSchema = z.object({
  name: z.string().min(1, '请输入赛事名称'),
});
type EventFormValues = z.infer<typeof eventSchema>;

export default function EventsPage() {
  const [events, setEvents] = useState<ScoringEvent[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  // 创建赛事相关
  const [createEventType, setCreateEventType] = useState<EventType | null>(null);
  const [editingEvent, setEditingEvent] = useState<ScoringEvent | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<ScoringEvent | null>(null);

  // 项目管理相关
  const [selectedEvent, setSelectedEvent] = useState<ScoringEvent | null>(null);
  const [addingProject, setAddingProject] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [qrProject, setQrProject] = useState<Project | null>(null);
  // 批量导入
  const [importingEvent, setImportingEvent] = useState<ScoringEvent | null>(null);
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);

  const eventForm = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: { name: '' },
  });

  const projectForm = useForm<ProjectFormValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: { name: '', number: '' },
  });

  const loadData = useCallback(async () => {
    const [eventsRes, projectsRes] = await Promise.all([
      supabase.from('events').select('*').order('created_at'),
      supabase.from('projects').select('*').order('number'),
    ]);
    if (eventsRes.data) setEvents(eventsRes.data);
    if (projectsRes.data) setProjects(projectsRes.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // 创建/编辑赛事
  const handleEventSubmit = async (values: EventFormValues) => {
    if (editingEvent) {
      const { error } = await supabase
        .from('events')
        .update({ name: values.name })
        .eq('id', editingEvent.id);
      if (error) { toast.error('更新失败'); return; }
      toast.success('赛事已更新');
      setEditingEvent(null);
    } else if (createEventType) {
      const { error } = await supabase
        .from('events')
        .insert({ name: values.name, type: createEventType });
      if (error) { toast.error('创建失败'); return; }
      toast.success('赛事已创建');
      setCreateEventType(null);
    }
    eventForm.reset();
    loadData();
  };

  // 删除赛事
  const handleDeleteEvent = async () => {
    if (!deletingEvent) return;
    const { error } = await supabase.from('events').delete().eq('id', deletingEvent.id);
    if (error) { toast.error('删除失败'); return; }
    toast.success('赛事已删除');
    setDeletingEvent(null);
    if (selectedEvent?.id === deletingEvent.id) setSelectedEvent(null);
    loadData();
  };

  // 添加/编辑项目
  const handleProjectSubmit = async (values: ProjectFormValues) => {
    if (editingProject) {
      const { error } = await supabase
        .from('projects')
        .update({ name: values.name, number: values.number })
        .eq('id', editingProject.id);
      if (error) { toast.error('更新失败'); return; }
      toast.success('项目已更新');
      setEditingProject(null);
    } else if (selectedEvent) {
      const { error } = await supabase
        .from('projects')
        .insert({ event_id: selectedEvent.id, name: values.name, number: values.number });
      if (error) { toast.error('添加失败'); return; }
      toast.success('项目已添加');
      setAddingProject(false);
    }
    projectForm.reset();
    loadData();
  };

  // 删除项目
  const handleDeleteProject = async () => {
    if (!deletingProject) return;
    const { error } = await supabase.from('projects').delete().eq('id', deletingProject.id);
    if (error) { toast.error('删除失败'); return; }
    toast.success('项目已删除');
    setDeletingProject(null);
    loadData();
  };

  // 批量导入项目
  const handleBatchImport = async () => {
    if (!importingEvent) return;
    const names = importText.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
    if (names.length === 0) {
      toast.error('请输入至少一个项目名称');
      return;
    }
    setImporting(true);
    try {
      // 查询该赛事已有项目的最大编号（纯数字比较）
      const existing = projects
        .filter((p) => p.event_id === importingEvent.id)
        .map((p) => parseInt(p.number, 10))
        .filter((n) => !isNaN(n));
      const maxNum = existing.length > 0 ? Math.max(...existing) : 0;

      const rows = names.map((name, i) => ({
        event_id: importingEvent.id,
        name,
        number: String(maxNum + i + 1),
      }));

      const { error } = await supabase.from('projects').insert(rows);
      if (error) { toast.error('批量导入失败，请重试'); return; }
      toast.success(`已成功导入 ${rows.length} 个项目，编号 ${rows[0].number}–${rows[rows.length - 1].number}`);
      setImportingEvent(null);
      setImportText('');
      loadData();
    } finally {
      setImporting(false);
    }
  };

  const getProjectsForEvent = (eventId: string) =>
    projects.filter((p) => p.event_id === eventId).sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));

  const getScoreUrl = (projectId: string) =>
    `${window.location.origin}/score/${projectId}`;

  const teamEvents = events.filter((e) => e.type === 'team');
  const individualEvents = events.filter((e) => e.type === 'individual');

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-muted-foreground text-sm">加载中…</div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="text-xl font-semibold text-foreground">赛事管理</h1>
          <p className="text-sm text-muted-foreground mt-1">管理团队赛与个人赛，为每个项目生成专属二维码</p>
        </div>

        {/* 新建赛事按钮 */}
        <div className="flex gap-3 flex-wrap">
          <Button
            onClick={() => { setCreateEventType('team'); eventForm.reset({ name: '' }); }}
            className="gap-2"
            disabled={teamEvents.length >= 1}
            title={teamEvents.length >= 1 ? '已存在一个团队赛，如需新建请先删除' : undefined}
          >
            <Users className="w-4 h-4" />
            新建团队赛
          </Button>
          <Button
            variant="outline"
            onClick={() => { setCreateEventType('individual'); eventForm.reset({ name: '' }); }}
            className="gap-2"
            disabled={individualEvents.length >= 1}
            title={individualEvents.length >= 1 ? '已存在一个个人赛，如需新建请先删除' : undefined}
          >
            <User className="w-4 h-4" />
            新建个人赛
          </Button>
          {(teamEvents.length >= 1 || individualEvents.length >= 1) && (
            <p className="w-full text-xs text-muted-foreground mt-0.5">
              每种赛型仅支持一个赛事，如需更换请先删除现有赛事。
            </p>
          )}
        </div>

        {/* 赛事列表 */}
        {events.length === 0 ? (
          <div className="bg-card border border-border rounded-sm p-8 text-center text-muted-foreground text-sm">
            暂无赛事，点击上方按钮创建
          </div>
        ) : (
          <div className="space-y-4">
            {[...teamEvents, ...individualEvents].map((event) => {
              const eventProjects = getProjectsForEvent(event.id);
              const isSelected = selectedEvent?.id === event.id;
              return (
                <div key={event.id} className="bg-card border border-border rounded-sm shadow-card overflow-hidden">
                  {/* 赛事头部 */}
                  <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
                    <div className="flex items-center gap-3 min-w-0">
                      <Badge variant={event.type === 'team' ? 'default' : 'secondary'} className="shrink-0">
                        {EVENT_TYPE_LABEL[event.type]}
                      </Badge>
                      <span className="font-medium text-sm truncate">{event.name}</span>
                      <span className="text-xs text-muted-foreground shrink-0">{eventProjects.length} 个项目</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="w-8 h-8"
                        onClick={() => {
                          setEditingEvent(event);
                          eventForm.reset({ name: event.name });
                        }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="w-8 h-8 text-destructive hover:text-destructive"
                        onClick={() => setDeletingEvent(event)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs"
                        onClick={() => setSelectedEvent(isSelected ? null : event)}
                      >
                        {isSelected ? '收起' : '管理项目'}
                      </Button>
                    </div>
                  </div>

                  {/* 项目列表 */}
                  {isSelected && (
                    <div className="p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">项目列表</span>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1 h-8 text-xs"
                            onClick={() => { setImportingEvent(event); setImportText(''); }}
                          >
                            <Upload className="w-3 h-3" />
                            批量导入
                          </Button>
                          <Button
                            size="sm"
                            className="gap-1 h-8 text-xs"
                            onClick={() => { setAddingProject(true); projectForm.reset({ name: '', number: '' }); }}
                          >
                            <Plus className="w-3 h-3" />
                            添加项目
                          </Button>
                        </div>
                      </div>

                      {eventProjects.length === 0 ? (
                        <p className="text-sm text-muted-foreground text-center py-4">暂无项目</p>
                      ) : (
                        <div className="space-y-2">
                          {eventProjects.map((project) => (
                            <div
                              key={project.id}
                              className="flex items-center justify-between px-3 py-2.5 bg-background border border-border rounded-sm"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="text-xs text-muted-foreground font-mono shrink-0 w-8">{project.number}</span>
                                <span className="text-sm font-medium truncate">{project.name}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="w-8 h-8"
                                  onClick={() => setQrProject(project)}
                                >
                                  <QrCode className="w-3.5 h-3.5 text-primary" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="w-8 h-8"
                                  onClick={() => {
                                    setEditingProject(project);
                                    projectForm.reset({ name: project.name, number: project.number });
                                  }}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="w-8 h-8 text-destructive hover:text-destructive"
                                  onClick={() => setDeletingProject(project)}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 创建/编辑赛事对话框 */}
      <Dialog
        open={!!createEventType || !!editingEvent}
        onOpenChange={(open) => {
          if (!open) { setCreateEventType(null); setEditingEvent(null); eventForm.reset(); }
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {editingEvent
                ? '编辑赛事'
                : `新建${createEventType ? EVENT_TYPE_LABEL[createEventType] : ''}`}
            </DialogTitle>
          </DialogHeader>
          <Form {...eventForm}>
            <form onSubmit={eventForm.handleSubmit(handleEventSubmit)} className="space-y-4">
              <FormField
                control={eventForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>赛事名称</FormLabel>
                    <FormControl>
                      <Input placeholder="请输入赛事名称" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit">{editingEvent ? '保存' : '创建'}</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* 添加/编辑项目对话框 */}
      <Dialog
        open={addingProject || !!editingProject}
        onOpenChange={(open) => {
          if (!open) { setAddingProject(false); setEditingProject(null); projectForm.reset(); }
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editingProject ? '编辑项目' : `添加项目 · ${selectedEvent?.name}`}</DialogTitle>
          </DialogHeader>
          <Form {...projectForm}>
            <form onSubmit={projectForm.handleSubmit(handleProjectSubmit)} className="space-y-4">
              <FormField
                control={projectForm.control}
                name="number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>项目编号</FormLabel>
                    <FormControl>
                      <Input placeholder="如：001、A01" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={projectForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>项目名称</FormLabel>
                    <FormControl>
                      <Input placeholder="请输入项目名称" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit">{editingProject ? '保存' : '添加'}</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* 二维码对话框 */}
      <Dialog open={!!qrProject} onOpenChange={(open) => { if (!open) setQrProject(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>项目二维码</DialogTitle>
          </DialogHeader>
          {qrProject && (
            <div className="flex flex-col items-center gap-4 py-2">
              <div className="bg-white p-3 rounded-sm border border-border">
                <QRCodeDataUrl text={getScoreUrl(qrProject.id)} width={200} />
              </div>
              <div className="text-center">
                <p className="text-sm font-medium">{qrProject.name}</p>
                <p className="text-xs text-muted-foreground mt-1">编号：{qrProject.number}</p>
                <p className="text-xs text-muted-foreground mt-1 break-all">{getScoreUrl(qrProject.id)}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(getScoreUrl(qrProject.id));
                  toast.success('链接已复制');
                }}
              >
                复制链接
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 批量导入项目对话框 */}
      <Dialog
        open={!!importingEvent}
        onOpenChange={(open) => { if (!open) { setImportingEvent(null); setImportText(''); } }}
      >
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <DialogHeader>
            <DialogTitle>批量导入项目 · {importingEvent?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              每行输入一个项目名称，系统将自动顺延编号。
              {(() => {
                if (!importingEvent) return '';
                const existing = projects
                  .filter((p) => p.event_id === importingEvent.id)
                  .map((p) => parseInt(p.number, 10))
                  .filter((n) => !isNaN(n));
                const maxNum = existing.length > 0 ? Math.max(...existing) : 0;
                return ` 当前最大编号：${maxNum}，新项目将从 ${maxNum + 1} 开始。`;
              })()}
            </p>
            <Textarea
              placeholder={"项目名称一\n项目名称二\n项目名称三"}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              className="min-h-[160px] font-mono text-sm resize-none"
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              预计导入：<span className="font-medium text-foreground">
                {importText.split('\n').map((l) => l.trim()).filter((l) => l.length > 0).length}
              </span> 个项目
            </p>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => { setImportingEvent(null); setImportText(''); }}
              disabled={importing}
            >
              取消
            </Button>
            <Button onClick={handleBatchImport} disabled={importing} className="gap-2">
              <Upload className="w-4 h-4" />
              {importing ? '导入中…' : '确认导入'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除赛事确认 */}
      <AlertDialog open={!!deletingEvent} onOpenChange={(open) => { if (!open) setDeletingEvent(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除赛事</AlertDialogTitle>
            <AlertDialogDescription>
              删除赛事「{deletingEvent?.name}」将同时删除其所有项目及评分数据，此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteEvent} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 删除项目确认 */}
      <AlertDialog open={!!deletingProject} onOpenChange={(open) => { if (!open) setDeletingProject(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除项目</AlertDialogTitle>
            <AlertDialogDescription>
              删除项目「{deletingProject?.name}」将同时删除其所有评分数据，此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteProject} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
