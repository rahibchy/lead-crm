"use client";
import { useState, useTransition } from "react";
import type { CustomField, FieldType } from "@/lib/database.types";
import { Alert, Badge, Button, Input, Select, Textarea } from "@/components/ui";
import { DownIcon, TrashIcon, UpIcon } from "@/components/icons";
import { addField, deleteField, reorderFields, updateField, type Result } from "../../actions";

const TYPE_LABEL: Record<FieldType, string> = { text: "Text", number: "Number", date: "Date", dropdown: "Dropdown" };

export function FieldsEditor({ projectId, fields }: { projectId: string; fields: CustomField[] }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>({});
  const [order, setOrder] = useState(fields);
  const [prev, setPrev] = useState(fields);
  if (prev !== fields) {
    setPrev(fields);
    setOrder(fields);
  }
  const [label, setLabel] = useState("");
  const [type, setType] = useState<FieldType>("text");
  const [options, setOptions] = useState("");

  const run = (fn: () => Promise<Result>, after?: (r: Result) => void) =>
    start(async () => {
      const r = await fn();
      setResult(r);
      after?.(r);
    });

  const move = (index: number, delta: number) => {
    const next = [...order];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    setOrder(next);
    run(() => reorderFields(projectId, next.map((f) => f.id)));
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-semibold">Custom fields</h2>
        <p className="text-sm text-muted">Extra fields shown on every lead in this project, and available as filters in the list view.</p>
      </div>
      {result.error ? <Alert>{result.error}</Alert> : result.message ? <Alert tone="success">{result.message}</Alert> : null}

      {order.length ? (
        <ol className="divide-y divide-border rounded-lg border border-border">
          {order.map((f, i) => (
            <FieldRow
              key={f.id}
              field={f}
              first={i === 0}
              last={i === order.length - 1}
              pending={pending}
              onMove={(d) => move(i, d)}
              onSave={(l, o) => run(() => updateField(projectId, f.id, l, o))}
              onDelete={() => run(() => deleteField(projectId, f.id))}
            />
          ))}
        </ol>
      ) : (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted">No custom fields yet.</p>
      )}

      <form
        className="space-y-3 rounded-lg bg-zinc-50 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => addField(projectId, label, type, options), (r) => {
            if (!r.error) {
              setLabel("");
              setOptions("");
            }
          });
        }}
      >
        <p className="text-sm font-medium">Add a field</p>
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Field name" placeholder="Field name, e.g. Industry" className="min-w-0 flex-1 basis-full sm:basis-0" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} />
          <Select aria-label="Field type" className="w-36" value={type} onChange={(e) => setType(e.target.value as FieldType)}>
            <option value="text">Text</option>
            <option value="number">Number</option>
            <option value="date">Date</option>
            <option value="dropdown">Dropdown</option>
          </Select>
        </div>
        {type === "dropdown" ? (
          <Textarea
            aria-label="Dropdown choices"
            placeholder={"Choices, one per line:\nFintech\nRetail\nHealthcare"}
            value={options}
            onChange={(e) => setOptions(e.target.value)}
          />
        ) : null}
        <Button type="submit" disabled={pending || !label.trim()}>Add field</Button>
      </form>
    </div>
  );
}

function FieldRow({
  field,
  first,
  last,
  pending,
  onMove,
  onSave,
  onDelete,
}: {
  field: CustomField;
  first: boolean;
  last: boolean;
  pending: boolean;
  onMove: (d: number) => void;
  onSave: (label: string, options: string | null) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(field.label);
  const [options, setOptions] = useState(field.options.join("\n"));
  const [confirming, setConfirming] = useState(false);

  return (
    <li className="space-y-2 p-2 sm:p-3" data-testid={`field-${field.label}`}>
      <div className="flex items-center gap-1.5">
        <div className="flex flex-col">
          <button type="button" aria-label={`Move ${field.label} up`} disabled={first || pending} onClick={() => onMove(-1)} className="rounded p-0.5 text-muted hover:bg-zinc-100 disabled:opacity-30">
            <UpIcon width={16} height={16} />
          </button>
          <button type="button" aria-label={`Move ${field.label} down`} disabled={last || pending} onClick={() => onMove(1)} className="rounded p-0.5 text-muted hover:bg-zinc-100 disabled:opacity-30">
            <DownIcon width={16} height={16} />
          </button>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{field.label}</p>
          {field.type === "dropdown" ? <p className="truncate text-xs text-muted">{field.options.join(" · ")}</p> : null}
        </div>
        <Badge tone="brand">{TYPE_LABEL[field.type]}</Badge>
        <Button size="sm" variant="ghost" onClick={() => setEditing((v) => !v)}>Edit</Button>
        <button type="button" aria-label={`Delete ${field.label}`} onClick={() => setConfirming((v) => !v)} className="rounded-md p-2 text-muted hover:bg-red-50 hover:text-danger">
          <TrashIcon width={18} height={18} />
        </button>
      </div>
      {editing ? (
        <form
          className="ml-7 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(label, field.type === "dropdown" ? options : null);
            setEditing(false);
          }}
        >
          <Input aria-label="Field name" className="h-9" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} />
          {field.type === "dropdown" ? (
            <Textarea aria-label="Dropdown choices (one per line)" value={options} onChange={(e) => setOptions(e.target.value)} />
          ) : null}
          <div className="flex gap-2">
            <Button size="sm" type="submit" disabled={pending}>Save</Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </form>
      ) : null}
      {confirming ? (
        <div className="ml-7 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm">
          <p>
            Remove <strong>{field.label}</strong> from the lead form? Values already entered are kept in the database but hidden. Adding a field with its original name brings them back.
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="danger" disabled={pending} onClick={onDelete}>Remove field</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
