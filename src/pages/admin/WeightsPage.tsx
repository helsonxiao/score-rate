import { useState, useEffect, useCallback } from 'react';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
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
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase } from '@/db/supabase';
import { toast } from 'sonner';
import type { Judge, Setting } from '@/types/index';
import { Plus, Pencil, Trash2, Save, Lock, Users } from 'lucide-react';

const judgeSchema = z.object({
  name: z.string().min(1, '请输入评委姓名'),
  max_votes: z.coerce
    .number({ invalid_type_error: '请输入正整数' })
    .int('必须为整数')
    .min(1, '最少 1 票')
    .max(999, '不超过 999 票'),
});
type JudgeFormValues = z.infer<typeof judgeSchema>;

const settingsSchema = z.object({
  audience_max_votes: z.coerce
    .number({ invalid_type_error: '请输入正整数' })
    .int('必须为整数')
    .min(0, '最小为0')
    .max(99999, '数值过大'),
  judge_password: z.string(),
});
type SettingsFormValues = z.infer<typeof settingsSchema>;

export default function WeightsPage() {
  const [judges, setJudges] = useState<Judge[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingJudge, setAddingJudge] = useState(false);
  const [editingJudge, setEditingJudge] = useState<Judge | null>(null);
  const [deletingJudge, setDeletingJudge] = useState<Judge | null>(null);

  const judgeForm = useForm<JudgeFormValues>({
    resolver: zodResolver(judgeSchema),
    defaultValues: { name: '', max_votes: 5 },
  });

  const settingsForm = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: { audience_max_votes: 100, judge_password: 'judge2024' },
  });

  const loadData = useCallback(async () => {
    const [judgesRes, settingsRes] = await Promise.all([
      supabase.from('judges').select('*').order('created_at'),
      supabase.from('settings').select('*'),
    ]);
    if (judgesRes.data) setJudges(judgesRes.data);
    if (settingsRes.data) {
      const map: Record<string, Setting> = {};
      for (const s of settingsRes.data) map[s.key] = s;
      settingsForm.reset({
        audience_max_votes: Number(map.audience_max_votes?.value ?? 100),
        judge_password: map.judge_password?.value ?? 'judge2024',
      });
    }
    setLoading(false);
  }, [settingsForm]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleJudgeSubmit = async (values: JudgeFormValues) => {
    if (editingJudge) {
      const { error } = await supabase.from('judges')
        .update({ name: values.name, max_votes: values.max_votes })
        .eq('id', editingJudge.id);
      if (error) { toast.error('更新失败'); return; }
      toast.success('评委信息已更新');
      setEditingJudge(null);
    } else {
      const { error } = await supabase.from('judges')
        .insert({ name: values.name, weight: 1, max_votes: values.max_votes });
      if (error) { toast.error(error.code === '23505' ? '该评委姓名已存在' : '添加失败'); return; }
      toast.success('评委已添加');
      setAddingJudge(false);
    }
    judgeForm.reset();
    loadData();
  };

  const handleDeleteJudge = async () => {
    if (!deletingJudge) return;
    const { error } = await supabase.from('judges').delete().eq('id', deletingJudge.id);
    if (error) { toast.error('删除失败'); return; }
    toast.success('评委已删除');
    setDeletingJudge(null);
    loadData();
  };

  const handleSettingsSubmit = async (values: SettingsFormValues) => {
    const updates = [
      { key: 'audience_max_votes', value: String(values.audience_max_votes) },
      { key: 'judge_password', value: values.judge_password },
    ];
    const errors: string[] = [];
    for (const u of updates) {
      const { error } = await supabase.from('settings')
        .update({ value: u.value, updated_at: new Date().toISOString() })
        .eq('key', u.key);
      if (error) errors.push(u.key);
    }
    if (errors.length > 0) { toast.error('部分设置保存失败'); return; }
    toast.success('设置已保存');
    loadData();
  };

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
      <div className="space-y-6 max-w-2xl">
        <div>
          <h1 className="text-xl font-semibold text-foreground">投票配置</h1>
          <p className="text-sm text-muted-foreground mt-1">管理评委信息、观众最大票数上限及系统参数</p>
        </div>

        {/* 全局设置 */}
        <div className="bg-card border border-border rounded-sm shadow-card">
          <div className="px-4 py-3 border-b border-border">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Lock className="w-4 h-4 text-primary" />
              全局设置
            </h2>
          </div>
          <div className="p-4">
            <Form {...settingsForm}>
              <form onSubmit={settingsForm.handleSubmit(handleSettingsSubmit)} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={settingsForm.control}
                    name="audience_max_votes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>观众最大票数上限（票）</FormLabel>
                        <FormControl>
                          <Input type="number" step="1" min="0" max="99999" {...field} />
                        </FormControl>
                        <p className="text-xs text-muted-foreground">
                          每个项目最多计入 {Number(settingsForm.watch('audience_max_votes')) || 100} 票观众票，超出部分不计入总分
                        </p>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={settingsForm.control}
                    name="judge_password"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>评委密码</FormLabel>
                        <FormControl>
                          <Input type="text" placeholder="评委身份验证密码" {...field} />
                        </FormControl>
                        <p className="text-xs text-muted-foreground">所有评委使用同一密码认证</p>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" size="sm" className="gap-2">
                    <Save className="w-4 h-4" />
                    保存设置
                  </Button>
                </div>
              </form>
            </Form>
          </div>
        </div>

        {/* 评委管理 */}
        <div className="bg-card border border-border rounded-sm shadow-card">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              评委列表 ({judges.length})
            </h2>
            <Button
              size="sm"
              className="gap-1 h-8 text-xs"
              onClick={() => { setAddingJudge(true); judgeForm.reset({ name: '' }); }}
            >
              <Plus className="w-3 h-3" />
              添加评委
            </Button>
          </div>
          <div className="p-4">
            {judges.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">暂无评委，点击上方按钮添加</p>
            ) : (
              <div className="space-y-2">
                {/* 表头 */}
                <div className="grid grid-cols-12 gap-3 px-3 py-1.5 text-xs text-muted-foreground font-medium">
                  <span className="col-span-6">姓名</span>
                  <span className="col-span-2 text-center">票数上限</span>
                  <span className="col-span-4 text-right">操作</span>
                </div>
                {judges.map((judge) => (
                  <div
                    key={judge.id}
                    className="grid grid-cols-12 gap-3 items-center px-3 py-2.5 bg-background border border-border rounded-sm"
                  >
                    <span className="col-span-6 text-sm font-medium truncate">{judge.name}</span>
                    <span className="col-span-2 text-center text-sm font-mono font-semibold text-primary">
                      {judge.max_votes}
                    </span>
                    <div className="col-span-4 flex justify-end gap-1">
                      <Button
                        variant="ghost" size="icon" className="w-8 h-8"
                        onClick={() => {
                          setEditingJudge(judge);
                          judgeForm.reset({ name: judge.name, max_votes: judge.max_votes });
                        }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="ghost" size="icon"
                        className="w-8 h-8 text-destructive hover:text-destructive"
                        onClick={() => setDeletingJudge(judge)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 计分规则说明 */}
        <div className="bg-accent border border-border rounded-sm px-4 py-3 space-y-1.5">
          <p className="text-xs text-accent-foreground font-medium">最终总票数计算公式</p>
          <p className="text-xs text-muted-foreground">
            最终总票数 = 评委总票数 + 有效观众票数
          </p>
          <p className="text-xs text-muted-foreground">
            有效观众票数 = min(观众实际票数, 观众最大票数上限)
          </p>
          <p className="text-xs text-muted-foreground">
            示例（上限100票）：观众票 = 120 → 有效观众票 = min(120, 100) = 100
          </p>
        </div>
      </div>

      {/* 添加/编辑评委对话框 */}
      <Dialog
        open={addingJudge || !!editingJudge}
        onOpenChange={(open) => {
          if (!open) { setAddingJudge(false); setEditingJudge(null); judgeForm.reset(); }
        }}
      >
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-sm">
          <DialogHeader>
            <DialogTitle>{editingJudge ? '编辑评委' : '添加评委'}</DialogTitle>
          </DialogHeader>
          <Form {...judgeForm}>
            <form onSubmit={judgeForm.handleSubmit(handleJudgeSubmit)} className="space-y-4">
              <FormField
                control={judgeForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>评委姓名</FormLabel>
                    <FormControl>
                      <Input placeholder="请输入评委姓名" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={judgeForm.control}
                name="max_votes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>最高可投票数（票）</FormLabel>
                    <FormControl>
                      <Input type="number" step="1" min="1" max="999" {...field} />
                    </FormControl>
                    <p className="text-xs text-muted-foreground">
                      该评委对每个项目最多投 {judgeForm.watch('max_votes') || 5} 票，外部专家可适当调高
                    </p>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit">{editingJudge ? '保存' : '添加'}</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* 删除评委确认 */}
      <AlertDialog open={!!deletingJudge} onOpenChange={(open) => { if (!open) setDeletingJudge(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除评委</AlertDialogTitle>
            <AlertDialogDescription>
              删除评委「{deletingJudge?.name}」后，其历史投票记录将解除关联，此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteJudge}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
