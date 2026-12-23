export type UploadedLabel = { path: string; name: string };
export type UploadState = "ready" | "uploading" | "uploaded" | "failed";
/** Successful uploads stay in the caller's array so retry only sends missing files. */
export async function uploadShippingLabels(
  files: File[],
  uploaded: UploadedLabel[],
  send: (file: File) => Promise<string>,
  progress: (states: UploadState[]) => void,
) {
  const states: UploadState[] = files.map((_, index) =>
    index < uploaded.length ? "uploaded" : "ready",
  );
  progress([...states]);
  for (let index = uploaded.length; index < files.length; index++) {
    states[index] = "uploading";
    progress([...states]);
    try {
      uploaded.push({
        path: await send(files[index]),
        name: files[index].name,
      });
      states[index] = "uploaded";
      progress([...states]);
    } catch (error) {
      states[index] = "failed";
      progress([...states]);
      throw error;
    }
  }
  return uploaded;
}
