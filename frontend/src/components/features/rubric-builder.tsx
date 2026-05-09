"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  RubricCriterion,
  RubricFormat,
  RubricItem,
} from "@/lib/api-client";

type RubricCriterionState = Omit<RubricCriterion, "levels"> & {
  ui_id: string;
  levels: (RubricCriterion["levels"][number] & { ui_id: string })[];
};

const EMPTY_CRITERION: RubricCriterionState = {
  ui_id: "criterion-content",
  name: "Content",
  max_marks: 5,
  levels: [
    {
      ui_id: "level-full-marks",
      label: "Full marks",
      marks: 5,
      description: "Meets expected answer",
    },
  ],
};

function newUiId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function toStateCriterion(
  criterion: RubricCriterion,
  criterionIndex: number,
): RubricCriterionState {
  return {
    ...criterion,
    ui_id: newUiId(`criterion-${criterionIndex}`),
    levels: criterion.levels.map((level, levelIndex) => ({
      ...level,
      ui_id: newUiId(`level-${criterionIndex}-${levelIndex}`),
    })),
  };
}

function toPayloadCriterion(criterion: RubricCriterionState): RubricCriterion {
  return {
    name: criterion.name,
    max_marks: criterion.max_marks,
    per_question_marks: criterion.per_question_marks,
    levels: criterion.levels.map((level) => ({
      label: level.label,
      marks: level.marks,
      description: level.description,
    })),
  };
}

function newCriterion(): RubricCriterionState {
  return {
    ...EMPTY_CRITERION,
    levels: EMPTY_CRITERION.levels.map((level) => ({ ...level })),
    ui_id: newUiId("criterion"),
  };
}

const FORMAT_HINTS: Record<RubricFormat, string> = {
  marks_based: "Use point values for each level.",
  percentage_based: "Use percentage weights that total 100%.",
  competency_based:
    "Use competency level labels such as Emerging or Proficient.",
};

const MARKS_LABELS: Record<RubricFormat, string> = {
  marks_based: "Max marks",
  percentage_based: "Weight %",
  competency_based: "Max level",
};

const LEVEL_LABELS: Record<RubricFormat, string> = {
  marks_based: "Level marks",
  percentage_based: "Level %",
  competency_based: "Level value",
};

export type RubricFormPayload = {
  name: string;
  description: string | null;
  subject: string | null;
  format: RubricFormat;
  criteria: RubricCriterion[];
};

export function RubricBuilder({
  initialRubric,
  onSubmit,
  saving,
}: {
  initialRubric?: RubricItem | null;
  onSubmit: (payload: RubricFormPayload) => Promise<void>;
  saving?: boolean;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [subject, setSubject] = useState("");
  const [format, setFormat] = useState<RubricFormat>("marks_based");
  const [criteria, setCriteria] = useState<RubricCriterionState[]>([
    newCriterion(),
  ]);

  useEffect(() => {
    if (!initialRubric) return;
    setName(
      initialRubric.is_template
        ? `${initialRubric.name} Custom`
        : initialRubric.name,
    );
    setDescription(initialRubric.description ?? "");
    setSubject(initialRubric.subject ?? "");
    setFormat(initialRubric.format);
    setCriteria(
      initialRubric.criteria.length
        ? initialRubric.criteria.map(toStateCriterion)
        : [newCriterion()],
    );
  }, [initialRubric]);

  const updateCriterion = (
    index: number,
    patch: Partial<RubricCriterionState>,
  ) => {
    setCriteria((current) =>
      current.map((criterion, itemIndex) =>
        itemIndex === index ? { ...criterion, ...patch } : criterion,
      ),
    );
  };

  const updateLevel = (
    criterionIndex: number,
    levelIndex: number,
    patch: Partial<RubricCriterionState["levels"][number]>,
  ) => {
    setCriteria((current) =>
      current.map((criterion, itemIndex) => {
        if (itemIndex !== criterionIndex) return criterion;
        return {
          ...criterion,
          levels: criterion.levels.map((level, idx) =>
            idx === levelIndex ? { ...level, ...patch } : level,
          ),
        };
      }),
    );
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await onSubmit({
      name,
      description: description || null,
      subject: subject || null,
      format,
      criteria: criteria.map(toPayloadCriterion),
    });
  };

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="rubric-name">Rubric name</Label>
          <Input
            id="rubric-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rubric-subject">Subject</Label>
          <Input
            id="rubric-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="rubric-description">Description</Label>
        <textarea
          id="rubric-description"
          className="min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="rubric-format">Format</Label>
        <select
          id="rubric-format"
          className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
          value={format}
          onChange={(e) => setFormat(e.target.value as RubricFormat)}
        >
          <option value="marks_based">Marks-based CBSE 9-point</option>
          <option value="percentage_based">Percentage-based</option>
          <option value="competency_based">Competency-based</option>
        </select>
        <p className="text-xs text-muted-foreground">{FORMAT_HINTS[format]}</p>
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-medium">Criteria</h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setCriteria((current) => [...current, newCriterion()])
            }
          >
            <PlusIcon className="size-3.5" /> Add criterion
          </Button>
        </div>
        {criteria.map((criterion, criterionIndex) => (
          <div
            key={criterion.ui_id}
            className="space-y-3 rounded-2xl border p-3"
          >
            <div className="grid gap-3 md:grid-cols-[1fr_8rem_auto]">
              <Input
                aria-label={`Criterion ${criterionIndex + 1} name`}
                value={criterion.name}
                onChange={(e) =>
                  updateCriterion(criterionIndex, { name: e.target.value })
                }
              />
              <Input
                aria-label={`Criterion ${criterionIndex + 1} ${MARKS_LABELS[format]}`}
                type="number"
                min="1"
                max={format === "percentage_based" ? 100 : undefined}
                value={criterion.max_marks}
                onChange={(e) =>
                  updateCriterion(criterionIndex, {
                    max_marks: Number(e.target.value),
                  })
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Remove criterion"
                disabled={criteria.length === 1}
                onClick={() =>
                  setCriteria((current) =>
                    current.filter((_, idx) => idx !== criterionIndex),
                  )
                }
              >
                <Trash2Icon className="size-4" />
              </Button>
            </div>
            <div className="space-y-2">
              {criterion.levels.map((level, levelIndex) => (
                <div
                  key={level.ui_id}
                  className="grid gap-2 md:grid-cols-[1fr_6rem_2fr]"
                >
                  <Input
                    aria-label="Level label"
                    value={level.label}
                    onChange={(e) =>
                      updateLevel(criterionIndex, levelIndex, {
                        label: e.target.value,
                      })
                    }
                  />
                  <Input
                    aria-label={LEVEL_LABELS[format]}
                    type="number"
                    max={format === "percentage_based" ? 100 : undefined}
                    value={level.marks}
                    onChange={(e) =>
                      updateLevel(criterionIndex, levelIndex, {
                        marks: Number(e.target.value),
                      })
                    }
                  />
                  <Input
                    aria-label="Level description"
                    value={level.description}
                    onChange={(e) =>
                      updateLevel(criterionIndex, levelIndex, {
                        description: e.target.value,
                      })
                    }
                  />
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  updateCriterion(criterionIndex, {
                    levels: [
                      ...criterion.levels,
                      {
                        ui_id: newUiId("level"),
                        label: "Partial",
                        marks: 1,
                        description: "Partially meets expectation",
                      },
                    ],
                  })
                }
              >
                <PlusIcon className="size-3.5" /> Add level
              </Button>
            </div>
          </div>
        ))}
      </div>
      <Button type="submit" disabled={saving || !name.trim()}>
        {saving ? "Saving..." : "Save rubric"}
      </Button>
    </form>
  );
}
