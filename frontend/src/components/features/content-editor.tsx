"use client";

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";

import { CitationChip } from "@/components/features/citation-chip";
import { ConfidenceBadge } from "@/components/features/confidence-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { GeneratedContent, GeneratedQuestion } from "@/lib/api-client";
import { citationKey, OPTION_KEYS } from "@/lib/content-utils";
import { cn } from "@/lib/utils";

function SortableQuestion({
  answerKeyVisible,
  onChange,
  onRemove,
  question,
}: {
  answerKeyVisible: boolean;
  onChange: (question: GeneratedQuestion) => void;
  onRemove: () => void;
  question: GeneratedQuestion;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: question.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <article
      className="rounded-xl border border-border bg-card p-4 shadow-sm"
      ref={setNodeRef}
      style={style}
    >
      <div className="mb-3 flex items-start gap-2">
        <button
          type="button"
          className="mt-1 rounded-md p-1 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Drag to reorder question"
          {...attributes}
          {...listeners}
        >
          <GripVerticalIcon className="size-4" />
        </button>
        <textarea
          className="min-h-16 flex-1 resize-y rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          value={question.question}
          onChange={(event) =>
            onChange({ ...question, question: event.target.value })
          }
          aria-label="Edit question text"
        />
      </div>
      {question.options ? (
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          {question.options.map((option, index) => (
            <input
              className="rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              key={`${question.id}-option-${OPTION_KEYS[index] ?? option}`}
              value={option}
              onChange={(event) => {
                const options = [...(question.options ?? [])];
                options[index] = event.target.value;
                onChange({ ...question, options });
              }}
              aria-label={`Edit option ${index + 1}`}
            />
          ))}
        </div>
      ) : null}
      {answerKeyVisible ? (
        <textarea
          className="mb-3 min-h-14 w-full resize-y rounded-lg border border-input bg-muted/30 px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          value={question.correct_answer ?? question.answer}
          onChange={(event) =>
            onChange({
              ...question,
              answer: event.target.value,
              correct_answer:
                question.correct_answer === undefined
                  ? undefined
                  : event.target.value,
            })
          }
          aria-label="Edit answer key"
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <ConfidenceBadge
          level={question.confidence}
          percentage={question.confidence_score}
        />
        <Badge variant={question.status === "approved" ? "default" : "outline"}>
          {question.status ?? "pending"}
        </Badge>
        {question.citations.map((citation) => (
          <CitationChip
            citation={citation}
            key={`${question.id}-citation-${citationKey(citation)}`}
          />
        ))}
        <div className="ml-auto flex gap-2">
          <Button
            size="sm"
            variant="outline"
            type="button"
            onClick={() => onChange({ ...question, status: "approved" })}
          >
            Approve
          </Button>
          <Button
            size="sm"
            variant="outline"
            type="button"
            onClick={() => onChange({ ...question, status: "rejected" })}
          >
            Reject
          </Button>
          <Button
            size="icon-sm"
            variant="destructive"
            type="button"
            onClick={onRemove}
          >
            <Trash2Icon className="size-4" />
            <span className="sr-only">Remove question</span>
          </Button>
        </div>
      </div>
    </article>
  );
}

export function ContentEditor({
  answerKeyVisible,
  className,
  content,
  onChange,
}: {
  answerKeyVisible: boolean;
  className?: string;
  content: GeneratedContent | null;
  onChange: (content: GeneratedContent) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const contentRef = useRef(content);
  contentRef.current = content;

  if (!content) {
    return (
      <div
        className={cn(
          "rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground",
          className,
        )}
      >
        Configure and generate content to preview it here.
      </div>
    );
  }

  const questions = content.questions ?? [];
  const setQuestions = (nextQuestions: GeneratedQuestion[]) => {
    const currentContent = contentRef.current;
    if (!currentContent) return;
    onChange({ ...currentContent, questions: nextQuestions });
  };
  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = questions.findIndex(
      (question) => question.id === active.id,
    );
    const newIndex = questions.findIndex((question) => question.id === over.id);
    if (oldIndex >= 0 && newIndex >= 0) {
      setQuestions(arrayMove(questions, oldIndex, newIndex));
    }
  };

  if (content.summary) {
    return (
      <article
        className={cn(
          "space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm",
          className,
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">{content.title}</h2>
          {content.confidence ? (
            <ConfidenceBadge
              level={content.confidence}
              percentage={content.confidence_score}
            />
          ) : null}
        </div>
        <textarea
          className="min-h-48 w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2 text-sm leading-6 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          value={content.summary}
          onChange={(event) =>
            onChange({ ...content, summary: event.target.value })
          }
          aria-label="Edit summary"
        />
        <div className="flex flex-wrap gap-2">
          {(content.citations ?? []).map((citation) => (
            <CitationChip
              citation={citation}
              key={`summary-citation-${citationKey(citation)}`}
            />
          ))}
        </div>
      </article>
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
      >
        <SortableContext
          items={questions.map((question) => question.id)}
          strategy={verticalListSortingStrategy}
        >
          {questions.map((question, index) => (
            <SortableQuestion
              answerKeyVisible={answerKeyVisible}
              key={question.id}
              question={question}
              onChange={(nextQuestion) => {
                const nextQuestions = [...questions];
                nextQuestions[index] = nextQuestion;
                setQuestions(nextQuestions);
              }}
              onRemove={() => {
                const removed = question;
                const previousId = questions[index - 1]?.id;
                const nextId = questions[index + 1]?.id;
                setQuestions(
                  questions.filter((item) => item.id !== question.id),
                );
                toast.warning("Question removed", {
                  action: {
                    label: "Undo",
                    onClick: () => {
                      const currentQuestions =
                        contentRef.current?.questions ?? [];
                      if (
                        currentQuestions.some((item) => item.id === removed.id)
                      ) {
                        return;
                      }
                      const restored = [...currentQuestions];
                      const nextIndex = nextId
                        ? restored.findIndex((item) => item.id === nextId)
                        : -1;
                      const previousIndex = previousId
                        ? restored.findIndex((item) => item.id === previousId)
                        : -1;
                      const insertIndex =
                        nextIndex >= 0
                          ? nextIndex
                          : previousIndex >= 0
                            ? previousIndex + 1
                            : Math.min(index, restored.length);
                      restored.splice(insertIndex, 0, removed);
                      setQuestions(restored);
                    },
                  },
                  closeButton: true,
                  duration: Number.POSITIVE_INFINITY,
                  icon: <RotateCcwIcon className="size-4" />,
                });
              }}
            />
          ))}
        </SortableContext>
      </DndContext>
    </div>
  );
}
