import { takesPictures, talkOfSchema, type AnySchema, type FileValue } from "@graview/core";
import { mayAttachPictures, MOST_PICTURES } from "@graview/core/rooms";
import { Files } from "@graview/primitives/pages";
import { useHostFiles } from "@graview/react/provider";
import { useState, type ClipboardEvent, type DragEvent, type RefObject } from "react";
import { CloseIcon, PictureIcon } from "./chat-message.js";
import type { PageContext } from "./page-context.js";

/*
 * A PICTURE IN WHAT IS SAID (Graview HQ feature:f-chat-pictures): pasted,
 * dropped or picked in a composer, sent to the host's upload as a record's
 * picture is (`HostFiles.upload`), shown small under the field with a way
 * to take each off, and posted with the words. Offered only where the host
 * takes pictures and the seat may attach them (`mayAttachPictures`: a
 * visitor only where the owner allowed it), as `post-message` holds.
 */

/** A composer's pictures: whether it takes them, those it carries, and what it is doing with them. */
export interface PictureAttaching {
  /** Whether this composer takes pictures at all. */
  readonly on: boolean;
  readonly pictures: readonly FileValue[];
  readonly setPictures: (next: readonly FileValue[]) => void;
  /** What was pasted or dropped, until the picker picks it up. */
  readonly incoming: readonly File[] | null;
  readonly taken: () => void;
  /** What it is sending, in words, while it sends. */
  readonly busy: string | null;
  readonly setBusy: (said: string | null) => void;
  readonly problems: readonly string[];
  readonly setProblems: (lines: readonly string[]) => void;
  /** A file is dragged over the composer. */
  readonly over: boolean;
  /** What the composer's form listens with: a paste, a drag, a drop. */
  readonly listen: {
    readonly onPaste: (event: ClipboardEvent<HTMLElement>) => void;
    readonly onDragOver: (event: DragEvent<HTMLElement>) => void;
    readonly onDragLeave: () => void;
    readonly onDrop: (event: DragEvent<HTMLElement>) => void;
  };
  /** Sent: nothing carried any more. */
  readonly clear: () => void;
}

/** A composer's form where it takes no picture: a paste, a drag and a drop left to the field. */
export const NO_LISTENING: PictureAttaching["listen"] = { onPaste: () => undefined, onDragOver: () => undefined, onDragLeave: () => undefined, onDrop: () => undefined };

const PICTURE_NAME =/\.(hei[cf]|png|jpe?g|gif|webp|avif|bmp)$/i;
/** The pictures among files a paste or a drop brought. */
const picturesIn = (list: FileList | null | undefined): File[] => Array.from(list ?? []).filter((file) => file.type.startsWith("image/") || PICTURE_NAME.test(file.name));

/** A composer's pictures; `enabled` false (a way that takes none, as asking the AI) turns them off. */
export function usePictureAttach(context: PageContext<AnySchema>, enabled = true): PictureAttaching {
  const host = useHostFiles();
  const [pictures, setPictures] = useState<readonly FileValue[]>([]);
  const [incoming, setIncoming] = useState<readonly File[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problems, setProblems] = useState<readonly string[]>([]);
  const [over, setOver] = useState(false);
  const on = enabled && !context.store.readOnly && takesPictures(host) && mayAttachPictures(context.principal, talkOfSchema(context.store.schema));
  const hasFiles = (event: DragEvent<HTMLElement>) => Array.from(event.dataTransfer?.types ?? []).includes("Files");
  return {
    on,
    pictures,
    setPictures,
    incoming,
    taken: () => setIncoming(null),
    busy,
    setBusy,
    problems,
    setProblems,
    over,
    listen: {
      onPaste: (event) => {
        if (!on) return;
        const pasted = picturesIn(event.clipboardData?.files);
        // Words copied with a picture of them (a document, a page) paste as the words: only a picture alone, as a screenshot is, is attached.
        if (pasted.length === 0 || (event.clipboardData?.getData?.("text/plain") ?? "").trim() !== "") return;
        event.preventDefault();
        setIncoming(pasted);
      },
      onDragOver: (event) => {
        if (!on || !hasFiles(event)) return;
        event.preventDefault();
        setOver(true);
      },
      onDragLeave: () => setOver(false),
      onDrop: (event) => {
        setOver(false);
        if (!on) return;
        const dropped = picturesIn(event.dataTransfer?.files);
        if (dropped.length === 0) return;
        event.preventDefault();
        setIncoming(dropped);
      },
    },
    clear: () => {
      setPictures([]);
      setProblems([]);
    },
  };
}

/** The button that picks pictures, at the field's start: nothing where the composer takes none. */
export function AttachButton({ attaching }: { readonly attaching: PictureAttaching }) {
  if (!attaching.on) return null;
  return (
    <Files
      as="attach"
      value={attaching.pictures}
      onChange={attaching.setPictures}
      most={MOST_PICTURES}
      label="Add a picture"
      incoming={attaching.incoming}
      onTaken={attaching.taken}
      onBusy={attaching.setBusy}
      onProblems={attaching.setProblems}
      className="gv-icon gv-attach"
      icon={<PictureIcon />}
    />
  );
}

/** The pictures a composer carries, small above its field, each with a way to take it off; and what sending them said. */
export function AttachedPictures({ attaching, field }: { readonly attaching: PictureAttaching; readonly field: RefObject<HTMLTextAreaElement | null> }) {
  const { pictures, busy, problems } = attaching;
  if (!attaching.on || (pictures.length === 0 && !busy && problems.length === 0)) return null;
  return (
    <div className="gv-attached" data-testid="composer-pictures">
      {pictures.length > 0 ? (
        <ul aria-label="Pictures to send" className="gv-attached-list">
          {pictures.map((picture) => (
            <li key={picture.href} data-testid="composer-picture" data-href={picture.href}>
              <Files as="thumb" file={picture} size={56} />
              <button
                type="button"
                className="gv-icon gv-attached-off"
                data-testid="composer-picture-remove"
                aria-label={`Take ${picture.caption ?? picture.name} off`}
                title="Take it off"
                onClick={() => {
                  attaching.setPictures(pictures.filter((one) => one.href !== picture.href));
                  // The button goes with the picture: the keyboard goes back to the field, never to the page's body.
                  field.current?.focus({ preventScroll: true });
                }}
              >
                <CloseIcon />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="gv-attached-said" aria-live="polite" data-testid="composer-picture-status" style={{ margin: 0 }}>
        {busy ?? ""}
      </p>
      {problems.length > 0 ? (
        <div role="alert" data-testid="composer-picture-refused" style={{ color: "var(--graview-bad)", fontSize: "var(--graview-text-small)" }}>
          {problems.map((line, index) => (
            <p key={index} style={{ margin: 0 }}>
              {line}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
