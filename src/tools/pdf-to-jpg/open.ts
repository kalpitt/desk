// Opens a pdf.js loading task for PDF to JPG: a password gives `locked`, any other file pdf.js cannot open gives
// `damaged`, and the task is destroyed on failure. The worker passes its own pdf.js task; unit tests pass pdf.js for Node.
import { ToolError } from '../../shell/errors.ts';

export async function openTask<Doc>(task: { promise: Promise<Doc>; destroy(): Promise<void> }): Promise<{ doc: Doc; destroy: () => Promise<void> }> {
  try {
    return { doc: await task.promise, destroy: () => task.destroy() };
  } catch (err) {
    await task.destroy();
    if (err instanceof Error && err.name === 'PasswordException') throw new ToolError('locked', 0);
    throw new ToolError('damaged', 0);
  }
}
