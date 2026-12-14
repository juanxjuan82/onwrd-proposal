import { useState, useEffect, useCallback } from "react";
import { useLocation, useSearch } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Loader2, Globe, Upload, Clock, ExternalLink, Sparkles,
  RotateCcw, FileText, AlertCircle, ChevronRight, ListChecks, Trash2,
} from "lucide-react";
import { format } from "date-fns";
import { runComplianceReviewAction } from "@/lib/compliance-review";
import { googleDocFailureMessage } from "@/lib/google-doc-action";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// ── Types ────────────────────────────────────────────────────────────────────
interface WorkspaceProposal {
  id: number;
  generationStatus: string | null;
  status: string;
  syncStatus: string | null;
  googleDocUrl: string | null;
  googleFileId: string | null;
  reviewRequired?: boolean;
  flaggedPhrases?: string[];
  generationError?: string | null;
  updatedAt: string | null;
}

interface WorkspaceItem {
  id: number;
  title: string;
  agency: string;
  category: string;
  status: string;
  sourceType: string | null;
  submissionType?: "eoi" | "rfp" | "rfq" | "unknown";
  deadline: string | null;
  valueAmount: string | null;
  sourceUrl: string | null;
  updatedAt: string;
  createdAt: string;
  proposalId: number | null;
  proposal: WorkspaceProposal | null;
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function sourceBadge(sourceType: string | null) {
  switch (sourceType) {
    case "crawler":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-blue-900/50 bg-blue-950/30 px-2 py-0.5 text-[10px] text-blue-400">
          <Globe className="w-2.5 h-2.5" /> Scraped
        </span>
      );
    case "rfp_upload":
    case "url":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-violet-900/50 bg-violet-950/30 px-2 py-0.5 text-[10px] text-violet-400">
          <Upload className="w-2.5 h-2.5" /> Uploaded
        </span>
      );
    case "pasted_text":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-900/50 bg-amber-950/30 px-2 py-0.5 text-[10px] text-amber-400">
          <FileText className="w-2.5 h-2.5" /> Pasted
        </span>
      );
    case "prospect_intake":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-900/50 bg-emerald-950/30 px-2 py-0.5 text-[10px] text-emerald-400">
          <FileText className="w-2.5 h-2.5" /> Intake
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700/50 bg-zinc-900/30 px-2 py-0.5 text-[10px] text-zinc-500">
          <Clock className="w-2.5 h-2.5" /> Manual
        </span>
      );
  }
}

function generationStatusLabel(genStatus: string | null): { label: string; color: string } | null {
  switch (genStatus) {
    case "extracting":
      return { label: "Extracting requirements…", color: "text-blue-400" };
    case "strategizing":
      return { label: "Building strategy…", color: "text-violet-400" };
    case "drafting":
      return { label: "Writing draft…", color: "text-amber-400" };
    case "failed":
      return { label: "Generation failed", color: "text-red-400" };
    case "ready":
      return null; // show action button instead
    default:
      return null;
  }
}

function isActiveGeneration(item: WorkspaceItem): boolean {
  const gs = item.proposal?.generationStatus;
  return gs === "extracting" || gs === "strategizing" || gs === "drafting";
}

function isHandoffComplete(proposal: WorkspaceProposal | null): boolean {
  if (!proposal) return false;
  if (proposal.syncStatus === "handoff_complete") return true;
  if (proposal.googleFileId &&
    proposal.syncStatus !== "pending_first_write" &&
    proposal.syncStatus !== "handoff_in_progress") {
    return true;
  }
  return false;
}

function isReady(proposal: WorkspaceProposal | null): boolean {
  if (!proposal) return false;
  const gs = proposal.generationStatus;
  if (gs === "ready") return true;
  if (!gs && (proposal.status === "ready_for_review" || proposal.status === "needs_onwrd_input" || proposal.status === "approved_for_export")) return true;
  return false;
}

// ── Action button ────────────────────────────────────────────────────────────
function ActionCell({
  item,
  onGenerate,
  generating,
  onCreateGoogleDoc,
  creatingDoc,
}: {
  item: WorkspaceItem;
  onGenerate: (id: number) => void;
  generating: boolean;
  onCreateGoogleDoc: (proposalId: number) => void;
  creatingDoc: boolean;
}) {
  const [, setLocation] = useLocation();
  const { proposal } = item;

  // Handoff complete → Open Google Doc
  if (proposal && isHandoffComplete(proposal) && proposal.googleDocUrl) {
    return (
      <a
        href={proposal.googleDocUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-xs text-emerald-400 border border-emerald-800/50 bg-emerald-950/30 rounded-md px-3 py-1.5 hover:bg-emerald-900/40 transition-colors whitespace-nowrap"
        onClick={(e) => e.stopPropagation()}
      >
        <ExternalLink className="w-3.5 h-3.5" />
        Open Google Doc
      </a>
    );
  }

  // Ready → create the Google Doc
  if (proposal && isReady(proposal)) {
    return (
      <Button
        size="sm"
        className="gap-1.5 text-xs bg-primary hover:bg-primary/90 whitespace-nowrap"
        onClick={(e) => { e.stopPropagation(); onCreateGoogleDoc(proposal.id); }}
        disabled={creatingDoc}
      >
        {creatingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
        {creatingDoc ? "Creating Google Doc…" : "Create Google Doc"}
      </Button>
    );
  }

  // Active generation → spinner + status text
  if (proposal && isActiveGeneration(item)) {
    const info = generationStatusLabel(proposal.generationStatus);
    return (
      <span className={`inline-flex items-center gap-1.5 text-xs ${info?.color ?? "text-muted-foreground"} whitespace-nowrap`}>
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        {info?.label ?? "Generating…"}
      </span>
    );
  }

  // Failed → Retry
  if (proposal?.generationStatus === "failed") {
    const needsFullSource =
      proposal.generationError?.includes("full tender/RFP document") ?? false;
    return (
      <div className="flex items-center gap-3">
        <span
          className="max-w-56 text-xs text-red-400"
          title={proposal.generationError ?? "Generation stopped before it completed."}
        >
          {proposal.generationError ?? "Generation stopped. Retry to start again."}
        </span>
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 text-xs border-red-800 text-red-400 hover:bg-red-950/30 whitespace-nowrap"
          onClick={(e) => {
            e.stopPropagation();
            if (needsFullSource) {
              window.location.href = `${BASE}/new?mode=import`;
              return;
            }
            onGenerate(item.id);
          }}
          disabled={generating}
        >
          {generating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : needsFullSource ? (
            <Upload className="w-3.5 h-3.5" />
          ) : (
            <RotateCcw className="w-3.5 h-3.5" />
          )}
          {needsFullSource ? "Import full RFP" : "Retry"}
        </Button>
      </div>
    );
  }

  // Has existing proposal but not generated → show Open Proposal link
  if (proposal && proposal.id && proposal.status !== "draft") {
    return (
      <Button
        size="sm"
        variant="outline"
        className="gap-1.5 text-xs whitespace-nowrap"
        onClick={(e) => { e.stopPropagation(); setLocation(`/proposals/${proposal.id}`); }}
      >
        <ChevronRight className="w-3.5 h-3.5" />
        Open Proposal
      </Button>
    );
  }

  // Idle → Generate Proposal
  return (
    <Button
      size="sm"
      className="gap-1.5 text-xs bg-[#0000FF] hover:bg-[#0000dd] whitespace-nowrap"
      onClick={(e) => { e.stopPropagation(); onGenerate(item.id); }}
      disabled={generating}
    >
      {generating ? (
        <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Starting…</>
      ) : (
        <><Sparkles className="w-3.5 h-3.5" /> Generate Proposal</>
      )}
    </Button>
  );
}

// ── Item card ─────────────────────────────────────────────────────────────────
function WorkspaceCard({
  item,
  onGenerate,
  generatingId,
  onCreateGoogleDoc,
  creatingDocId,
  highlighted,
  selectionMode,
  selected,
  onToggleSelected,
}: {
  item: WorkspaceItem;
  onGenerate: (id: number) => void;
  generatingId: number | null;
  onCreateGoogleDoc: (proposalId: number) => void;
  creatingDocId: number | null;
  highlighted: boolean;
  selectionMode: boolean;
  selected: boolean;
  onToggleSelected: () => void;
}) {
  const [, setLocation] = useLocation();
  const generating = generatingId === item.id;
  const creatingDoc = creatingDocId === (item.proposal?.id ?? -1);

  const handleCardClick = () => {
    if (selectionMode) {
      onToggleSelected();
      return;
    }
    if (item.proposal?.id) {
      setLocation(`/proposals/${item.proposal.id}`);
    }
  };

  return (
    <div
      className={`group bg-card border rounded-lg transition-colors ${item.proposal?.id ? "hover:border-primary/40 cursor-pointer" : ""} ${highlighted ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""}`}
      onClick={item.proposal?.id ? handleCardClick : undefined}
    >
      <div className="flex items-center gap-4 px-5 py-4">
        {selectionMode && item.proposal?.id && (
          <Checkbox
            checked={selected}
            onCheckedChange={onToggleSelected}
            onClick={(event) => event.stopPropagation()}
            aria-label={`Select proposal for ${item.title}`}
            data-testid={`proposal-select-${item.proposal.id}`}
          />
        )}
        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            {sourceBadge(item.sourceType)}
            {item.proposal?.status === "needs_onwrd_input" && (
              <span className="inline-flex items-center gap-1 text-[10px] text-amber-400">
                <AlertCircle className="w-2.5 h-2.5" /> Needs Input
              </span>
            )}
            {item.proposal?.reviewRequired && (
              <span
                className="inline-flex items-center gap-1 text-[10px] text-red-400"
                title={`Flagged phrases: ${(item.proposal.flaggedPhrases ?? []).join(", ")}`}
                data-testid={`badge-review-required-${item.id}`}
              >
                <AlertCircle className="w-2.5 h-2.5" /> Review Required
              </span>
            )}
          </div>
          <h2 className="text-sm font-medium text-foreground leading-snug mb-1 truncate">
            {item.title}
          </h2>
          <p className="text-xs text-muted-foreground">
            {item.agency} · {item.category}
            {item.deadline ? ` · Due ${format(new Date(item.deadline), "MMM d, yyyy")}` : ""}
            {item.valueAmount ? ` · ${item.valueAmount}` : ""}
          </p>
        </div>

        {/* Action */}
        <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
          <ActionCell
            item={item}
            onGenerate={onGenerate}
            generating={generating}
            onCreateGoogleDoc={onCreateGoogleDoc}
            creatingDoc={creatingDoc}
          />
        </div>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function ProposalsWorkspace() {
  const { toast } = useToast();
  const [items, setItems] = useState<WorkspaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generatingId, setGeneratingId] = useState<number | null>(null);
  const [creatingDocId, setCreatingDocId] = useState<number | null>(null);
  const [highlightedId, setHighlightedId] = useState<number | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedProposalIds, setSelectedProposalIds] = useState<Set<number>>(
    new Set(),
  );
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [preflightOpen, setPreflightOpen] = useState(false);
  const [preflight, setPreflight] = useState<any>(null);
  const [preflightOpportunityId, setPreflightOpportunityId] = useState<number | null>(null);
  const [editableSubmissionType, setEditableSubmissionType] = useState("unknown");
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const search = useSearch();

  // Derive highlighted opportunity from ?opportunity= URL param
  useEffect(() => {
    const params = new URLSearchParams(search);
    const oppId = params.get("opportunity");
    if (oppId) {
      const id = Number(oppId);
      if (!isNaN(id)) setHighlightedId(id);
    }
  }, [search]);

  const fetchWorkspace = useCallback(async () => {
    try {
      const r = await fetch(`${BASE}/api/proposals/workspace`);
      if (!r.ok) throw new Error("Failed to fetch workspace");
      const data = await r.json() as WorkspaceItem[];
      setItems(data);
    } catch (err) {
      console.error("Workspace fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchWorkspace();
  }, [fetchWorkspace]);

  // Poll while any item is actively generating
  useEffect(() => {
    const hasActive = items.some(isActiveGeneration);
    if (!hasActive) return;
    const interval = setInterval(() => { void fetchWorkspace(); }, 3000);
    return () => clearInterval(interval);
  }, [items, fetchWorkspace]);

  const handleCreateGoogleDoc = async (proposalId: number) => {
    setCreatingDocId(proposalId);
    try {
      const r = await fetch(`${BASE}/api/proposals/${proposalId}/export`, { method: "POST" });
      const body = await r.json().catch(() => ({})) as { docUrl?: string; googleDocUrl?: string; error?: string; code?: string };
      if (!r.ok) {
        if (body.code === "google_doc_canonical") {
          toast({ title: "Google Doc already exists", description: "Open the existing Google Doc from this proposal.", variant: "destructive" });
          await fetchWorkspace();
          return;
        }
        toast({
          title: "Google Doc not created",
          description: googleDocFailureMessage(r.status, body.error),
          variant: "destructive",
        });
        return;
      }
      await fetchWorkspace();
      const docUrl = body.docUrl ?? body.googleDocUrl;
      toast({
        title: "Google Doc created",
        description: docUrl ? (
          <Button variant="outline" size="sm" asChild>
            <a href={docUrl} target="_blank" rel="noopener noreferrer">Open Google Doc</a>
          </Button>
        ) : "The proposal was added to your configured Google Drive folder.",
      });
    } catch (err) {
      toast({ title: "Google Doc not created", description: (err as Error).message, variant: "destructive" });
    } finally {
      setCreatingDocId(null);
    }
  };

  const handleGenerate = async (opportunityId: number) => {
    setGeneratingId(opportunityId);
    try {
      const r = await fetch(`${BASE}/api/opportunities/${opportunityId}/preflight`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const body = await r.json();
      if (!r.ok) {
        toast({ title: "Could not prepare review", description: body.error ?? "Unknown error", variant: "destructive" });
        return;
      }
      const item = items.find((entry) => entry.id === opportunityId);
      setEditableSubmissionType(item?.submissionType ?? "unknown");
      setPreflight(body);
      setPreflightOpportunityId(opportunityId);
      setPreflightOpen(true);
    } catch (err) {
      toast({ title: "Error", description: (err as Error).message, variant: "destructive" });
    } finally {
      setGeneratingId(null);
    }
  };

  const confirmGenerate = async (withPlaceholders: boolean) => {
    if (preflightOpportunityId === null) return;
    setGeneratingId(preflightOpportunityId);
    try {
      const item = items.find((entry) => entry.id === preflightOpportunityId);
      const outcome = await runComplianceReviewAction({
        persistedSubmissionType: item?.submissionType ?? "unknown",
        selectedSubmissionType: editableSubmissionType,
        hasMandatoryGaps: Boolean(preflight?.hasMandatoryGaps && editableSubmissionType === "eoi"),
        generateWithPlaceholders: withPlaceholders,
        saveSubmissionType: async (submissionType) => {
          const saved = await fetch(`${BASE}/api/opportunities/${preflightOpportunityId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ submissionType }),
          });
          if (!saved.ok) throw new Error("Could not save the submission type.");
        },
        refreshCompliancePlan: async () => {
          const checked = await fetch(`${BASE}/api/opportunities/${preflightOpportunityId}/preflight`, { method: "POST" });
          const nextPreflight = await checked.json();
          if (!checked.ok) throw new Error(nextPreflight.error ?? "Could not refresh the compliance plan.");
          setPreflight(nextPreflight);
          await fetchWorkspace();
        },
        startGeneration: async (generateWithPlaceholders) => {
          const response = await fetch(`${BASE}/api/opportunities/${preflightOpportunityId}/run-full-generation`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ generateWithPlaceholders }),
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error ?? "Could not start generation.");
          setPreflightOpen(false);
          toast({ title: "Generating proposal…", description: "The draft will use the source document and compliance plan." });
          await fetchWorkspace();
        },
      });
      if (outcome === "submission-type-updated") {
        toast({ title: "Submission type saved", description: "Review the updated compliance plan, then continue." });
        return;
      }
      if (outcome === "blocked") {
        toast({
          title: "Mandatory information is missing",
          description: "Add the missing evidence or choose Generate with placeholders to continue.",
          variant: "destructive",
        });
      }
    } catch (err) {
      toast({ title: "Generation not started", description: (err as Error).message, variant: "destructive" });
    } finally {
      setGeneratingId(null);
    }
  };

  const proposalItems = items.filter((item) => item.proposal?.id);
  const allProposalsSelected =
    proposalItems.length > 0 &&
    proposalItems.every((item) => selectedProposalIds.has(item.proposal!.id));

  const toggleProposalSelection = (proposalId: number) => {
    setSelectedProposalIds((current) => {
      const next = new Set(current);
      if (next.has(proposalId)) next.delete(proposalId);
      else next.add(proposalId);
      return next;
    });
  };

  const toggleSelectAllProposals = () => {
    if (allProposalsSelected) {
      setSelectedProposalIds(new Set());
      return;
    }
    setSelectedProposalIds(
      new Set(proposalItems.map((item) => item.proposal!.id)),
    );
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedProposalIds(new Set());
  };

  const handleBulkDelete = async () => {
    const ids = [...selectedProposalIds];
    if (ids.length === 0) return;
    setBulkDeleting(true);
    try {
      const r = await fetch(`${BASE}/api/proposals/bulk-delete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const body = await r.json().catch(() => ({})) as {
        deletedCount?: number;
        error?: string;
      };
      if (!r.ok) {
        toast({
          title: "Delete failed",
          description: body.error ?? "Could not delete the selected proposals.",
          variant: "destructive",
        });
        return;
      }
      exitSelectionMode();
      setBulkDeleteOpen(false);
      await fetchWorkspace();
      toast({
        title: "Proposals deleted",
        description: `${body.deletedCount ?? ids.length} proposal${(body.deletedCount ?? ids.length) === 1 ? "" : "s"} deleted.`,
      });
    } catch (err) {
      toast({
        title: "Delete failed",
        description: (err as Error).message,
        variant: "destructive",
      });
    } finally {
      setBulkDeleting(false);
    }
  };

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white mb-1 tracking-tight">Proposals</h1>
            <p className="text-muted-foreground text-sm">Generate and review proposals, then create Google Docs for your opportunities.</p>
          </div>
          {!loading && proposalItems.length > 0 && (
            <div className="flex items-center gap-2">
              {selectionMode ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={toggleSelectAllProposals}
                    data-testid="select-all-proposals"
                  >
                    <ListChecks className="w-3.5 h-3.5 mr-1.5" />
                    {allProposalsSelected ? "Clear all" : "Select all"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={exitSelectionMode}
                    data-testid="cancel-proposal-selection"
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={selectedProposalIds.size === 0}
                    onClick={() => setBulkDeleteOpen(true)}
                    data-testid="delete-selected-proposals"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                    Delete{selectedProposalIds.size > 0 ? ` (${selectedProposalIds.size})` : ""}
                  </Button>
                </>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectionMode(true)}
                  data-testid="select-proposals"
                >
                  <ListChecks className="w-3.5 h-3.5 mr-1.5" />
                  Select proposals
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full rounded-lg" />)}
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 px-4 border border-dashed rounded-lg bg-card/50">
          <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <FileText className="w-6 h-6 text-primary" />
          </div>
          <h3 className="text-lg font-medium text-foreground mb-2">No proposals yet</h3>
          <p className="text-muted-foreground mb-6 max-w-sm mx-auto">
            Upload or paste an RFP to get started, or select an opportunity from Discover.
          </p>
          <div className="flex items-center justify-center gap-3">
            <Button variant="outline" size="sm" onClick={() => window.location.href = `${BASE}/new?mode=import`}>
              <Upload className="w-3.5 h-3.5 mr-1.5" /> Upload RFP
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.location.href = `${BASE}/new?mode=paste`}>
              <FileText className="w-3.5 h-3.5 mr-1.5" /> Paste RFP Text
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <WorkspaceCard
              key={item.id}
              item={item}
              onGenerate={handleGenerate}
              generatingId={generatingId}
              onCreateGoogleDoc={handleCreateGoogleDoc}
              creatingDocId={creatingDocId}
              highlighted={item.id === highlightedId}
              selectionMode={selectionMode}
              selected={item.proposal?.id ? selectedProposalIds.has(item.proposal.id) : false}
              onToggleSelected={() => {
                if (item.proposal?.id) toggleProposalSelection(item.proposal.id);
              }}
            />
          ))}
        </div>
      )}

      <AlertDialog open={preflightOpen} onOpenChange={setPreflightOpen}>
        <AlertDialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Review submission type and evidence gaps</AlertDialogTitle>
            <AlertDialogDescription>
              The source document and extracted requirements will guide the draft. An EOI is not a full technical proposal.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label className="block text-sm font-medium">
            Submission type
            <select
              className="mt-2 block w-full rounded-md border bg-background px-3 py-2"
              value={editableSubmissionType}
              onChange={(event) => setEditableSubmissionType(event.target.value)}
            >
              <option value="eoi">EOI / qualifications</option>
              <option value="rfp">RFP / technical proposal</option>
              <option value="rfq">RFQ / quotation</option>
              <option value="unknown">Unknown</option>
            </select>
          </label>
          {preflight && (
            <div className="space-y-3 text-sm">
              <p className="font-medium">Requirement plan: {preflight.requirementPlan?.length ?? 0} source requirements reviewed.</p>
              {preflight.pagePlan?.instruction && <p className="text-muted-foreground">{preflight.pagePlan.instruction}</p>}
              {[
                ["Missing firm facts", preflight.missingFirmFacts],
                ["Incomplete experience records", (preflight.missingExperienceFields ?? []).map((record: any) => `${record.title}: ${record.fields.join(", ")}`)],
                ["Missing corporate documents", preflight.missingCorporateDocuments],
              ].map(([heading, values]) => Array.isArray(values) && values.length > 0 && (
                <div key={String(heading)}>
                  <p className="font-medium text-amber-700 dark:text-amber-300">{heading}</p>
                  <ul className="list-disc pl-5 text-muted-foreground">
                    {values.map((value: string) => <li key={value}>{value}</li>)}
                  </ul>
                </div>
              ))}
              <div className="max-h-40 overflow-y-auto rounded border p-3">
                {(preflight.requirementPlan ?? []).map((item: any) => (
                  <p key={item.requirementId} className="mb-2">
                    <span className="font-medium">{item.isMandatory ? "Mandatory" : "Optional"} — {item.status}:</span> {item.requirementText}
                  </p>
                ))}
              </div>
            </div>
          )}
          {preflight?.hasMandatoryGaps && editableSubmissionType === "eoi" && (
            <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">
              Missing mandatory information blocks a complete EOI. Choose Generate with placeholders only if you accept a draft with clearly marked gaps; complete the missing evidence before creating its Google Doc.
            </p>
          )}
          <AlertDialogFooter className="gap-2 sm:justify-between">
            <div className="flex gap-2">
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              {(preflight?.hasMandatoryGaps || editableSubmissionType === "eoi") && (
                <Button variant="outline" onClick={() => { window.location.href = `${BASE}/knowledge`; }}>
                  Add firm or experience data
                </Button>
              )}
            </div>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void confirmGenerate(Boolean(preflight?.hasMandatoryGaps && editableSubmissionType === "eoi"));
              }}
            >
              {preflight?.hasMandatoryGaps && editableSubmissionType === "eoi"
                ? "Generate with placeholders"
                : "Generate proposal"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selectedProposalIds.size} selected proposal{selectedProposalIds.size === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the selected proposal records and their generated sections. Linked opportunities will remain available so you can create new proposals from them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                void handleBulkDelete();
              }}
              disabled={bulkDeleting}
              data-testid="confirm-delete-selected-proposals"
            >
              {bulkDeleting ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5 mr-1.5" />}
              {bulkDeleting ? "Deleting…" : "Delete permanently"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
