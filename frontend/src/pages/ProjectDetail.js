import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  Circle,
  Sparkles,
  AlertTriangle,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import axios from 'axios';
import { toast } from 'sonner';
import { API } from '../App';

const ProjectDetail = ({ onLogout }) => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [feedbackDialog, setFeedbackDialog] = useState(false);
  const [selectedPhase, setSelectedPhase] = useState(null);
  const [feedbackStatus, setFeedbackStatus] = useState('completed');
  const [feedbackNotes, setFeedbackNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadProject();
  }, [projectId]);

  const loadProject = async () => {
    try {
      const response = await axios.get(`${API}/projects/${projectId}`);
      setProject(response.data);
    } catch (error) {
      toast.error('Failed to load project');
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const getTimeRemaining = (deadline) => {
    const now = new Date();
    const deadlineDate = new Date(deadline);
    const diffMs = deadlineDate - now;
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);

    if (diffMs < 0) {
      return { text: 'OVERDUE', color: 'text-time-critical', bgColor: 'bg-time-critical/10', urgent: true };
    } else if (diffHours < 24) {
      return {
        text: `${diffHours}H LEFT`,
        color: 'text-time-warning',
        bgColor: 'bg-time-warning/10',
        urgent: true,
      };
    } else if (diffDays < 7) {
      return {
        text: `${diffDays}D LEFT`,
        color: 'text-time-warning',
        bgColor: 'bg-time-warning/10',
        urgent: false,
      };
    } else {
      return {
        text: `${diffDays}D LEFT`,
        color: 'text-muted-foreground',
        bgColor: 'bg-muted',
        urgent: false,
      };
    }
  };

  const handleProvideFeedback = (phase) => {
    setSelectedPhase(phase);
    setFeedbackDialog(true);
  };

  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      await axios.post(
        `${API}/projects/${projectId}/phases/${selectedPhase.phase_id}/feedback`,
        {
          status: feedbackStatus,
          notes: feedbackNotes,
        }
      );
      toast.success('Feedback submitted!');
      setFeedbackDialog(false);
      setFeedbackNotes('');
      loadProject();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to submit feedback');
    } finally {
      setSubmitting(false);
    }
  };

  const getPhaseIcon = (status) => {
    if (status === 'completed') {
      return <CheckCircle2 className="w-5 h-5 text-success" />;
    } else if (status === 'active') {
      return <Clock className="w-5 h-5 text-ai-active animate-pulse" />;
    } else {
      return <Circle className="w-5 h-5 text-muted-foreground" />;
    }
  };

  const getPhaseStatusBadge = (phase) => {
    if (phase.status === 'completed') {
      return <Badge className="bg-success/20 text-success border-success/30">Completed</Badge>;
    } else if (phase.status === 'active') {
      const timeInfo = getTimeRemaining(phase.deadline);
      const now = new Date();
      const deadline = new Date(phase.deadline);
      
      if (deadline < now && !phase.feedback_given) {
        return (
          <Badge className="bg-time-critical/20 text-time-critical border-time-critical/30">
            Needs Feedback
          </Badge>
        );
      }
      return <Badge className="bg-ai-active/20 text-ai-active border-ai-active/30">Active</Badge>;
    } else {
      return <Badge variant="outline">Pending</Badge>;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground">Loading project...</div>
      </div>
    );
  }

  if (!project) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b border-white/10 bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate('/dashboard')}
              data-testid="back-to-dashboard-btn"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="flex-1">
              <h1 className="text-2xl font-heading font-bold uppercase tracking-tight">
                {project.title}
              </h1>
              <p className="text-sm text-muted-foreground">
                {project.completion_percentage}% Complete • {project.status}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column - Project Info */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="lg:col-span-4"
          >
            <Card className="p-6 border-white/10 bg-card/50 backdrop-blur-sm mb-6">
              <h2 className="text-lg font-heading font-bold uppercase mb-4">Project Details</h2>
              <div className="space-y-4">
                <div>
                  <Label className="text-xs text-muted-foreground uppercase">Description</Label>
                  <p className="text-sm mt-1">{project.description}</p>
                </div>

                <div>
                  <Label className="text-xs text-muted-foreground uppercase">Progress</Label>
                  <div className="mt-2">
                    <Progress value={project.completion_percentage} className="h-3" />
                    <p className="text-xs text-muted-foreground mt-1">
                      {project.phases.filter((p) => p.status === 'completed').length} of{' '}
                      {project.phases.length} phases completed
                    </p>
                  </div>
                </div>

                <div>
                  <Label className="text-xs text-muted-foreground uppercase">Skill Stack</Label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {project.skill_stack.map((skill, idx) => (
                      <Badge key={idx} variant="secondary" className="font-normal">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div>
                  <Label className="text-xs text-muted-foreground uppercase">Created</Label>
                  <p className="text-sm mt-1">
                    {new Date(project.created_at).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </p>
                </div>

                {project.completed_at && (
                  <div>
                    <Label className="text-xs text-muted-foreground uppercase">Completed</Label>
                    <p className="text-sm mt-1">
                      {new Date(project.completed_at).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </p>
                  </div>
                )}
              </div>
            </Card>

            <Card className="p-6 border-ai-active/20 bg-ai-active/5 backdrop-blur-sm">
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-5 h-5 text-ai-active" />
                <h3 className="font-heading font-bold uppercase text-sm">AI-Powered</h3>
              </div>
              <p className="text-xs text-muted-foreground">
                This project timeline was generated by AI. You'll receive proactive notifications when phase
                deadlines approach or pass.
              </p>
            </Card>
          </motion.div>

          {/* Right Column - Phases Timeline */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="lg:col-span-8"
          >
            <div className="mb-6">
              <h2 className="text-2xl font-heading font-bold uppercase tracking-tight">
                Project Phases
              </h2>
              <p className="text-sm text-muted-foreground">
                Track your progress through each phase
              </p>
            </div>

            <div className="space-y-4">
              {project.phases.map((phase, idx) => {
                const timeInfo = getTimeRemaining(phase.deadline);
                const now = new Date();
                const deadline = new Date(phase.deadline);
                const needsFeedback = deadline < now && !phase.feedback_given && phase.status === 'active';

                return (
                  <motion.div
                    key={phase.phase_id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.1 }}
                  >
                    <Card
                      className={`p-6 border-white/10 bg-card/50 backdrop-blur-sm ${
                        phase.status === 'active' ? 'ring-2 ring-ai-active/30' : ''
                      } ${needsFeedback ? 'ring-2 ring-time-critical/50' : ''}`}
                      data-testid={`phase-card-${phase.phase_id}`}
                    >
                      <div className="flex items-start gap-4">
                        <div className="mt-1">{getPhaseIcon(phase.status)}</div>
                        <div className="flex-1">
                          <div className="flex items-start justify-between mb-2">
                            <div>
                              <h3 className="text-lg font-heading font-bold">{phase.name}</h3>
                              <p className="text-sm text-muted-foreground">{phase.description}</p>
                            </div>
                            {getPhaseStatusBadge(phase)}
                          </div>

                          <div className="grid grid-cols-2 gap-4 mt-4">
                            <div>
                              <Label className="text-xs text-muted-foreground uppercase">
                                Estimated Time
                              </Label>
                              <p className="text-sm font-heading font-bold mt-1">
                                {phase.estimated_hours}H
                              </p>
                            </div>
                            <div>
                              <Label className="text-xs text-muted-foreground uppercase">
                                Deadline
                              </Label>
                              <p className={`text-sm font-heading font-bold mt-1 ${timeInfo.color}`}>
                                {new Date(phase.deadline).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                            </div>
                          </div>

                          {phase.status === 'active' && (
                            <div className="mt-4">
                              <div className={`p-3 rounded-md ${timeInfo.bgColor} flex items-center justify-between`}>
                                <div className="flex items-center gap-2">
                                  {timeInfo.urgent && <AlertTriangle className="w-4 h-4" />}
                                  <span className={`text-sm font-heading font-bold ${timeInfo.color}`}>
                                    {timeInfo.text}
                                  </span>
                                </div>
                                {needsFeedback && (
                                  <Button
                                    size="sm"
                                    onClick={() => handleProvideFeedback(phase)}
                                    data-testid={`provide-feedback-btn-${phase.phase_id}`}
                                  >
                                    Provide Feedback
                                  </Button>
                                )}
                              </div>
                            </div>
                          )}

                          {phase.feedback_given && (
                            <div className="mt-4 p-3 rounded-md bg-success/10 border border-success/20">
                              <p className="text-xs text-success">
                                ✓ Feedback submitted for this phase
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </div>

      {/* Feedback Dialog */}
      <Dialog open={feedbackDialog} onOpenChange={setFeedbackDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl uppercase">Phase Feedback</DialogTitle>
          </DialogHeader>
          {selectedPhase && (
            <form onSubmit={handleSubmitFeedback} className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground mb-4">
                  How did the <strong>{selectedPhase.name}</strong> phase go?
                </p>
              </div>

              <div className="space-y-2">
                <Label>Phase Status</Label>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant={feedbackStatus === 'completed' ? 'default' : 'outline'}
                    className="w-full"
                    onClick={() => setFeedbackStatus('completed')}
                    data-testid="feedback-completed-btn"
                  >
                    <ThumbsUp className="w-4 h-4 mr-2" />
                    Completed
                  </Button>
                  <Button
                    type="button"
                    variant={feedbackStatus === 'in-progress' ? 'default' : 'outline'}
                    className="w-full"
                    onClick={() => setFeedbackStatus('in-progress')}
                    data-testid="feedback-in-progress-btn"
                  >
                    <ThumbsDown className="w-4 h-4 mr-2" />
                    Still Working
                  </Button>
                </div>
              </div>

              <div>
                <Label htmlFor="feedback-notes">Notes (Optional)</Label>
                <Textarea
                  id="feedback-notes"
                  placeholder="Any challenges or notes about this phase..."
                  rows={4}
                  value={feedbackNotes}
                  onChange={(e) => setFeedbackNotes(e.target.value)}
                  data-testid="feedback-notes-input"
                />
              </div>

              <Button type="submit" className="w-full" disabled={submitting} data-testid="submit-feedback-btn">
                {submitting ? 'Submitting...' : 'Submit Feedback'}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ProjectDetail;
