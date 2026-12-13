import type { RecentPresentationFile, PresentationFileContext, OpenPresentationFile } from "./types";
import type { AppUpdateState } from "./updates";

declare global {
  interface Window {
    desktop?: {
      office?: import("./api/OfficePanel").OfficeBridge;
      readonly platform?: string;
      readonly windowSessionId?: string;
      readonly initialLayout?: string;
      readonly recovering?: boolean;
      newWindow?(layout: string): Promise<void>;
      activeSessions?(): Promise<string[]>;
      markDirty?(dirty: boolean): void;
      importFailed?(): void;
      shareCopy?(token: string, data: unknown): void;
      readCopy?(token: string): Promise<unknown>;
      getUpdateState?(): Promise<AppUpdateState>;
      checkUpdates?(): Promise<AppUpdateState>;
      downloadUpdate?(): Promise<AppUpdateState>;
      installUpdate?(): Promise<AppUpdateState>;
      cancelUpdate?(): Promise<AppUpdateState>;
      revealUpdate?(): Promise<AppUpdateState>;
      openUpdatePage?(): Promise<AppUpdateState>;
      setAutomaticUpdates?(enabled: boolean): Promise<AppUpdateState>;
      onUpdateState?(callback: (state: AppUpdateState) => void): () => void;
      pasteTableClipboard?(): Promise<void>;
      editTextClipboard?(action: "copy" | "cut" | "paste"): Promise<void>;
      loadOfficeCalibriFonts?(): Promise<
        Array<{
          family: "Calibri" | "Calibri Light";
          weight: number;
          style: "normal" | "italic";
          bytes: Uint8Array;
        }>
      >;
      loadOfficeLightFont?(): Promise<Uint8Array | null>;
      setChromeTheme?(theme: "dark" | "light"): Promise<void>;
      setPresentationMode?(enabled: boolean): Promise<void>;
      listCaptureSources?(): Promise<
        Array<{ id: string; name: string; thumbnail: string }>
      >;
      captureSource?(id: string): Promise<string>;
      onPresentationEnded?(callback: () => void): () => void;
      saveFile(payload: {
        name: string;
        data: Uint8Array;
        extensions: ["pptx"];
        context?: { token?: string; saveAs?: boolean };
      }): Promise<string | PresentationFileContext | null>;
      saveRecoveryData?(payload: { name: string; data: Uint8Array; extension: "json" | "zip" | "bin" }): Promise<boolean>;
      openFile(): Promise<OpenPresentationFile | null>;
      takeRequestedFile?(): Promise<OpenPresentationFile | null>;
      onOpenRequested?(callback: () => void): () => void;
      recentFiles?(): Promise<RecentPresentationFile[]>;
      openRecentFile?(id: string): Promise<OpenPresentationFile | null>;
      exportPDF(name: string): Promise<string | null>;
      print(): Promise<boolean>;
      onMenu(callback: (action: string) => void): () => void;
    };
  }
}
