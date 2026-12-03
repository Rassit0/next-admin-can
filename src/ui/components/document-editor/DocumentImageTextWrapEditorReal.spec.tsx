/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, act, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { DocumentEditor, type DocumentEditorRef } from "./index";

beforeAll(() => {
  if (!Range.prototype.getClientRects) {
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  }
  if (!Range.prototype.getBoundingClientRect) {
    Range.prototype.getBoundingClientRect = () =>
      ({
        bottom: 0,
        height: 0,
        left: 0,
        right: 0,
        top: 0,
        width: 0,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
  }
});

describe("Fase 5.4 — Real DocumentEditor (sin mocks) con ReactNodeViewRenderer", () => {
  it("seleccionar Izquierda y luego Debajo actualiza el DOM real y los atributos ProseMirror", async () => {
    const ref = React.createRef<DocumentEditorRef>();

    const { container, getByTestId } = render(
      <DocumentEditor
        editorRef={ref}
        profile="news"
        defaultValue={
          '<figure class="doc-image doc-image--float-left" data-node="documentImage" data-layout="float-left" data-asset-id="a-real" data-width="50%"><img src="https://cdn.can.org/real.jpg" alt="Real" /></figure><p>Párrafo siguiente al lado o debajo.</p>'
        }
      />,
    );

    const editor = ref.current?.getEditorInstance();
    expect(editor).toBeTruthy();

    // Seleccionar el nodo de imagen (posición 0)
    act(() => {
      editor!.commands.setNodeSelection(0);
    });

    const wrapBelowBtn = await waitFor(() => getByTestId("image-btn-wrap-below"));
    const wrapAroundBtn = getByTestId("image-btn-wrap-around");
    expect(wrapAroundBtn).toHaveAttribute("aria-pressed", "true");
    expect(wrapBelowBtn).toHaveAttribute("aria-pressed", "false");

    // Verificar antes del clic
    const figureBefore = container.querySelector('figure[data-node="documentImage"]') as HTMLElement;
    expect(figureBefore).not.toBeNull();
    expect(figureBefore.getAttribute("data-text-wrap")).toBe("wrap");
    expect(figureBefore.className).toContain("float-left");

    // Hacer clic en el botón "Debajo"
    await act(async () => {
      fireEvent.mouseDown(wrapBelowBtn);
      fireEvent.click(wrapBelowBtn);
    });

    const jsonAfter = ref.current?.getJSON();
    const htmlAfter = ref.current?.getHTML();

    const firstBlock = jsonAfter?.doc.content?.[0];
    expect(firstBlock?.type).toBe("documentImage");
    if (firstBlock?.type === "documentImage") {
      expect(firstBlock.attrs).toMatchObject({
        layout: "float-left",
        textWrap: "below",
      });
    }
    expect(htmlAfter).toContain('data-text-wrap="below"');

    await waitFor(() => {
      const figureAfter = container.querySelector('figure[data-node="documentImage"]') as HTMLElement;
      expect(figureAfter.getAttribute("data-text-wrap")).toBe("below");
    });

    const figureAfter = container.querySelector('figure[data-node="documentImage"]') as HTMLElement;
    expect(figureAfter.className).toContain("doc-image--align-left");
    expect(figureAfter.className).toContain("doc-image--wrap-below");
    expect(figureAfter.className).toContain("float-none");
    expect(figureAfter.className).toContain("clear-both");
    expect(figureAfter.className).not.toContain("doc-image--float-left");
    expect(figureAfter.className).not.toMatch(/(?:^|\s)float-left(?:\s|$)/);
    expect(figureAfter.style.float).toBe("none");
    expect(figureAfter.style.clear).toBe("both");
    expect(figureAfter.style.display).toBe("block");
    expect(figureAfter.style.marginLeft).toBe("0px");
    expect(figureAfter.style.marginRight).toBe("auto");
    expect(wrapBelowBtn).toHaveAttribute("aria-pressed", "true");
  });
});
