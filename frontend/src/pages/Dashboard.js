import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  LogOut,
  Clock,
  TrendingUp,
  CheckCircle2,
  FolderKanban,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import axios from 'axios';
import { toast } from 'sonner';
import { API } from '../App';

const Dashboard = ({ onLogout }) => {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [projects, setProjects] = useState([]);
  const [completedProjects, setCompletedProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const [newProject, setNewProject] = useState({ title: '', description: '' });

  useEffect(() => {
    const userData = localStorage.getItem('user');
    if (userData) {
      setUser(JSON.parse(userData));
    }
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [statsRes, activeRes, completedRes] = await Promise.all([
        axios.get(`${API}/dashboard/stats`),
        axios.get(`${API}/projects?status=active`),
        axios.get(`${API}/projects?status=completed`),
      ]);

      setStats(statsRes.data);
      setProjects(activeRes.data);
      setCompletedProjects(completedRes.data);
    } catch (error) {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    setCreating(true);

    try {
      const response = await axios.post(`${API}/projects`, newProject);
      toast.success('Project created! AI is analyzing your requirements...');
      setCreateDialogOpen(false);
      setNewProject({ title: '', description: '' });
      loadData();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to create project');
    } finally {
      setCreating(false);
    }
  };

  const getTimeRemaining = (deadline) => {
    const now = new Date();
    const deadlineDate = new Date(deadline);
    const diffMs = deadlineDate - now;
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);

    if (diffMs < 0) {
      return { text: 'OVERDUE', color: 'text-time-critical', urgent: true };
    } else if (diffHours < 24) {
      return { text: `${diffHours}H LEFT`, color: 'text-time-warning', urgent: true };
    } else if (diffDays < 7) {
      return { text: `${diffDays}D LEFT`, color: 'text-time-warning', urgent: false };
    } else {
      return { text: `${diffDays}D LEFT`, color: 'text-muted-foreground', urgent: false };
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground">Loading dashboard...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b border-white/10 bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-heading font-bold uppercase tracking-tight">
                PROACTIVE PM
              </h1>
              <p className="text-sm text-muted-foreground">Welcome back, {user?.name}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={onLogout}
              data-testid="logout-btn"
            >
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8">
        {/* Stats Grid */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8"
        >
          <Card className="p-6 border-white/10 bg-card/50 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
              <FolderKanban className="w-8 h-8 text-ai-active" />
              <span className="text-3xl font-heading font-bold">{stats?.total_projects || 0}</span>
            </div>
            <p className="text-sm text-muted-foreground uppercase tracking-wide">Total Projects</p>
          </Card>

          <Card className="p-6 border-white/10 bg-card/50 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
              <TrendingUp className="w-8 h-8 text-time-warning" />
              <span className="text-3xl font-heading font-bold">{stats?.active_projects || 0}</span>
            </div>
            <p className="text-sm text-muted-foreground uppercase tracking-wide">Active Projects</p>
          </Card>

          <Card className="p-6 border-white/10 bg-card/50 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
              <CheckCircle2 className="w-8 h-8 text-success" />
              <span className="text-3xl font-heading font-bold">{stats?.completed_projects || 0}</span>
            </div>
            <p className="text-sm text-muted-foreground uppercase tracking-wide">Completed</p>
          </Card>
        </motion.div>

        {/* Upcoming Deadlines */}
        {stats?.upcoming_deadlines && stats.upcoming_deadlines.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="mb-8"
          >
            <Card className="p-6 border-white/10 bg-card/50 backdrop-blur-sm">
              <div className="flex items-center gap-3 mb-4">
                <AlertCircle className="w-5 h-5 text-time-warning" />
                <h2 className="text-xl font-heading font-bold uppercase">Upcoming Deadlines</h2>
              </div>
              <div className="space-y-3">
                {stats.upcoming_deadlines.map((deadline, idx) => {
                  const timeInfo = getTimeRemaining(deadline.deadline);
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 rounded-md bg-secondary/50 hover:bg-secondary transition-colors"
                    >
                      <div>
                        <p className="font-medium">{deadline.project_title}</p>
                        <p className="text-sm text-muted-foreground">{deadline.phase_name}</p>
                      </div>
                      <div className={`font-heading font-bold ${timeInfo.color}`}>
                        {timeInfo.text}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </motion.div>
        )}

        {/* Projects Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <Tabs defaultValue="current" className="w-full">
            <div className="flex items-center justify-between mb-6">
              <TabsList>
                <TabsTrigger value="current" data-testid="current-projects-tab">
                  Current Projects
                </TabsTrigger>
                <TabsTrigger value="completed" data-testid="completed-projects-tab">
                  Completed
                </TabsTrigger>
              </TabsList>

              <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                <DialogTrigger asChild>
                  <Button data-testid="create-project-btn">
                    <Plus className="w-4 h-4 mr-2" />
                    New Project
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[500px]">
                  <DialogHeader>
                    <DialogTitle className="font-heading text-2xl uppercase">
                      Create New Project
                    </DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleCreateProject} className="space-y-4">
                    <div>
                      <Label htmlFor="project-title">Project Title</Label>
                      <Input
                        id="project-title"
                        placeholder="E-commerce Platform"
                        value={newProject.title}
                        onChange={(e) => setNewProject({ ...newProject, title: e.target.value })}
                        required
                        data-testid="project-title-input"
                      />
                    </div>
                    <div>
                      <Label htmlFor="project-description">
                        Project Description
                        <span className="text-xs text-muted-foreground ml-2">
                          (Be detailed - AI will analyze this)
                        </span>
                      </Label>
                      <Textarea
                        id="project-description"
                        placeholder="Build a full-stack e-commerce platform with user authentication, product catalog, shopping cart, and payment integration..."
                        rows={6}
                        value={newProject.description}
                        onChange={(e) =>
                          setNewProject({ ...newProject, description: e.target.value })
                        }
                        required
                        data-testid="project-description-input"
                      />
                    </div>
                    <div className="flex items-center gap-2 p-3 bg-ai-active/10 rounded-md border border-ai-active/20">
                      <Sparkles className="w-4 h-4 text-ai-active" />
                      <p className="text-xs text-muted-foreground">
                        AI will analyze your description and generate skill stack, phases, and time estimates
                      </p>
                    </div>
                    <Button type="submit" className="w-full" disabled={creating} data-testid="create-project-submit-btn">
                      {creating ? 'Creating...' : 'Create Project'}
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>

            <TabsContent value="current" data-testid="current-projects-list">
              {projects.length === 0 ? (
                <Card className="p-12 border-white/10 bg-card/50 backdrop-blur-sm text-center">
                  <FolderKanban className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-xl font-heading font-bold mb-2">No Active Projects</h3>
                  <p className="text-muted-foreground mb-6">
                    Start your first project and let AI guide you through the phases
                  </p>
                  <Button onClick={() => setCreateDialogOpen(true)} data-testid="empty-create-project-btn">
                    <Plus className="w-4 h-4 mr-2" />
                    Create Project
                  </Button>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {projects.map((project) => (
                    <Card
                      key={project.project_id}
                      className="p-6 border-white/10 bg-card/50 backdrop-blur-sm hover:border-white/20 transition-all cursor-pointer"
                      onClick={() => navigate(`/projects/${project.project_id}`)}
                      data-testid={`project-card-${project.project_id}`}
                    >
                      <h3 className="text-lg font-heading font-bold mb-2">{project.title}</h3>
                      <p className="text-sm text-muted-foreground mb-4 line-clamp-2">
                        {project.description}
                      </p>
                      <div className="flex items-center gap-2 mb-3">
                        <div className="flex-1 h-2 bg-secondary rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-ai-active to-success transition-all"
                            style={{ width: `${project.completion_percentage}%` }}
                          />
                        </div>
                        <span className="text-xs font-heading font-bold">
                          {project.completion_percentage}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          {project.phases.length} phases
                        </span>
                        <span className="text-muted-foreground">
                          {project.phases.filter((p) => p.status === 'completed').length} completed
                        </span>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="completed" data-testid="completed-projects-list">
              {completedProjects.length === 0 ? (
                <Card className="p-12 border-white/10 bg-card/50 backdrop-blur-sm text-center">
                  <CheckCircle2 className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-xl font-heading font-bold mb-2">No Completed Projects Yet</h3>
                  <p className="text-muted-foreground">
                    Projects that reach 70%+ completion will appear here
                  </p>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {completedProjects.map((project) => (
                    <Card
                      key={project.project_id}
                      className="p-6 border-success/20 bg-card/50 backdrop-blur-sm hover:border-success/30 transition-all cursor-pointer"
                      onClick={() => navigate(`/projects/${project.project_id}`)}
                      data-testid={`completed-project-card-${project.project_id}`}
                    >
                      <div className="flex items-start justify-between mb-2">
                        <h3 className="text-lg font-heading font-bold">{project.title}</h3>
                        <CheckCircle2 className="w-5 h-5 text-success" />
                      </div>
                      <p className="text-sm text-muted-foreground mb-4 line-clamp-2">
                        {project.description}
                      </p>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-success font-bold">
                          {project.completion_percentage}% Complete
                        </span>
                        <span className="text-muted-foreground">
                          {new Date(project.completed_at).toLocaleDateString()}
                        </span>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </motion.div>
      </div>
    </div>
  );
};

export default Dashboard;
