export function assertTrustedRendererFrame(
  event,
  mainWindow,
  appUrl,
  label = "renderer",
) {
  const webContents = mainWindow?.webContents;
  const senderFrame = event?.senderFrame;

  if (
    !webContents ||
    event?.sender !== webContents ||
    !senderFrame ||
    senderFrame !== webContents.mainFrame ||
    !appUrl
  ) {
    throw new Error(`Untrusted ${label} IPC sender.`);
  }

  let expectedOrigin;
  try {
    expectedOrigin = new URL(appUrl).origin;
  } catch {
    throw new Error(`Untrusted ${label} IPC origin.`);
  }

  if (
    typeof senderFrame.origin !== "string" ||
    senderFrame.origin !== expectedOrigin
  ) {
    throw new Error(`Untrusted ${label} IPC origin.`);
  }
}
