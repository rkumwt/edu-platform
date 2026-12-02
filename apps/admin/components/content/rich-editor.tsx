"use client";

import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Button } from "@repo/ui/components/button";
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo,
  Undo,
} from "lucide-react";

/**
 * Notes editor (Tiptap, self-hosted). Produces HTML; the API sanitises it
 * with an allow-list before saving, so what you see here is a safe subset.
 */
export function RichEditor({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
}) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: false }),
      Link.configure({ openOnClick: false, protocols: ["http", "https", "mailto"] }),
      Placeholder.configure({ placeholder: "Write the note… (Hindi typing works too)" }),
    ],
    content: value,
    editable: !disabled,
    immediatelyRender: false, // avoids SSR hydration mismatch in Next.js
    onUpdate: ({ editor: e }) => onChange(e.getHTML()),
    editorProps: {
      attributes: {
        class: "prose prose-sm max-w-none min-h-64 p-4 focus:outline-none",
        "aria-label": "Note body",
      },
    },
  });
  if (!editor) return <div className="min-h-64 rounded-md border" />;

  const tool = (label: string, Icon: typeof Bold, run: () => void, active = false) => (
    <Button
      type="button"
      size="icon"
      variant={active ? "secondary" : "ghost"}
      className="size-8"
      aria-label={label}
      title={label}
      onClick={run}
      disabled={disabled}
    >
      <Icon />
    </Button>
  );
  const c = () => editor.chain().focus();
  return (
    <div className="rounded-md border">
      <div className="flex flex-wrap gap-1 border-b p-1">
        {tool(
          "Heading",
          Heading2,
          () => c().toggleHeading({ level: 2 }).run(),
          editor.isActive("heading", { level: 2 }),
        )}
        {tool(
          "Subheading",
          Heading3,
          () => c().toggleHeading({ level: 3 }).run(),
          editor.isActive("heading", { level: 3 }),
        )}
        {tool("Bold", Bold, () => c().toggleBold().run(), editor.isActive("bold"))}
        {tool("Italic", Italic, () => c().toggleItalic().run(), editor.isActive("italic"))}
        {tool(
          "Bullet list",
          List,
          () => c().toggleBulletList().run(),
          editor.isActive("bulletList"),
        )}
        {tool(
          "Numbered list",
          ListOrdered,
          () => c().toggleOrderedList().run(),
          editor.isActive("orderedList"),
        )}
        {tool("Quote", Quote, () => c().toggleBlockquote().run(), editor.isActive("blockquote"))}
        {tool("Code block", Code, () => c().toggleCodeBlock().run(), editor.isActive("codeBlock"))}
        {tool(
          "Link",
          Link2,
          () => {
            const url = prompt("Link URL", editor.getAttributes("link").href ?? "https://");
            if (url === null) return;
            if (!url) c().unsetLink().run();
            else c().extendMarkRange("link").setLink({ href: url }).run();
          },
          editor.isActive("link"),
        )}
        {tool("Undo", Undo, () => c().undo().run())}
        {tool("Redo", Redo, () => c().redo().run())}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
