/** An API key for an OpenAI-compatible endpoint (OpenAI, or any model server
 * by its address), as a stable DOM island: the secret only lives in the
 * password input property and the pending IPC call, never in render state,
 * HTML attributes or storage. */
export class KeyForm {
  readonly element = document.createElement("form");
  private generation = 0;
  private busy = false;
  private operationId: string | null = null;
  private readonly keyInput: HTMLInputElement;
  private readonly model: HTMLSelectElement;
  private readonly remember: HTMLInputElement;
  private readonly status: HTMLElement;
  private readonly endpoint: HTMLInputElement;
  constructor(readonly providerKey: string, private readonly request: <T>(method: string, args?: Record<string, unknown>) => Promise<T>, private readonly compatible: { endpoint: string; model: string }) {
    this.element.className = "st-google";
    this.element.setAttribute("aria-label", "OpenAI-compatible connection");
    this.element.autocomplete = "off";
    this.element.innerHTML = `<label>Base URL<input type="url" name="base-url" spellcheck="false" maxlength="2048" required></label><p class="st-hint">Check the address before entering your key. Check key sends it to this endpoint to list models. No chat or files are sent. A server on your own machines can go without a key.</p><label>API key<input type="password" name="compatible-key" aria-label="OpenAI-compatible API key" autocomplete="off" spellcheck="false" autocapitalize="off" maxlength="4096"></label>
      <div class="st-google-actions"><button type="submit" class="st-link">Check key</button><button type="button" class="st-link" data-google-forget>Clear / cancel</button></div>
      <label>Chat model<select aria-label="OpenAI-compatible chat model" disabled><option value="">Check a key to discover models</option></select></label>
      <p class="st-hint">Choose a model that supports streamed Chat Completions and tools. Listing a model does not test those features.</p>
      <label class="st-google-consent"><input type="checkbox">Save this key in my protected local configuration file (not encrypted)</label>
      <p class="st-hint">Saving enables this endpoint for chats, including as a fallback if another provider fails. Only connect endpoints you trust.</p>
      <button type="button" class="st-link" data-google-save disabled>Save &amp; connect</button>
      <p class="st-hint" role="status" aria-live="polite" tabindex="-1">Enter a key here, not in chat. Clear / cancel or leaving this page clears it from this form.</p>`;
    this.endpoint = this.element.querySelector('input[type="url"]')!;
    this.endpoint.value = compatible.endpoint || "https://api.openai.com/v1";
    this.endpoint.readOnly = Boolean(compatible.endpoint);
    // Never carry a pasted key or an earlier consent to a different destination.
    this.endpoint.addEventListener("input", () => { this.clear(); });
    this.keyInput = this.element.querySelector('input[type="password"]')!;
    this.model = this.element.querySelector("select")!;
    this.remember = this.element.querySelector('input[type="checkbox"]')!;
    this.status = this.element.querySelector('[role="status"]')!;
    this.element.addEventListener("submit", event => { event.preventDefault(); event.stopPropagation(); void this.run("check"); });
    this.element.querySelector("[data-google-save]")!.addEventListener("click", () => void this.run("save"));
    this.element.querySelector("[data-google-forget]")!.addEventListener("click", () => { this.clear(); this.keyInput.focus(); });
    this.keyInput.addEventListener("input", () => {
      this.generation++;
      this.model.replaceChildren(new Option("Check this key to discover models", ""));
      this.remember.checked = false;
      this.status.textContent = "Key changed. Check it before connecting.";
      this.controls();
    });
    this.remember.addEventListener("change", () => this.controls());
    this.model.addEventListener("change", () => this.controls());
  }
  focus() { (this.endpoint.readOnly ? this.keyInput : this.endpoint).focus(); }
  clear() {
    this.generation++;
    if (this.busy && this.operationId) void this.request("compatible-cancel", { operationId: this.operationId }).catch(() => {});
    this.operationId = null;
    this.busy = false;
    this.keyInput.value = "";
    this.remember.checked = false;
    this.model.replaceChildren(new Option("Check a key to discover models", ""));
    this.status.textContent = "Key cleared from this form. No saved connection was removed.";
    this.controls();
  }
  /// A key isn't needed by a server of your own (the host checks which it is).
  private consents() { return this.remember.checked || !this.keyInput.value.trim(); }
  private controls() {
    const ready = Boolean(this.model.value) && !this.busy;
    this.endpoint.disabled = this.busy;
    this.keyInput.disabled = this.busy;
    this.remember.disabled = this.busy;
    this.model.disabled = this.busy || !this.model.value;
    this.element.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled = this.busy;
    this.element.querySelector<HTMLButtonElement>("[data-google-save]")!.disabled = !ready || !this.consents();
    this.element.setAttribute("aria-busy", String(this.busy));
  }
  private async run(action: "check" | "save") {
    if (this.busy || (action === "save" && (!this.model.value || !this.consents()))) return;
    const generation = ++this.generation;
    const operationId = this.operationId = [...crypto.getRandomValues(new Uint32Array(4))].map(n => n.toString(16)).join("-");
    this.busy = true;
    this.status.textContent = action === "check" ? "Checking key and listing models…" : "Saving connection…";
    this.controls();
    let failed = false;
    try {
      const result = await this.request<{ models: { id: string }[]; message: string }>(`compatible-${action}`, {
        url: this.endpoint.value.trim(),
        apiKey: this.keyInput.value.trim(), model: this.model.value, key: this.providerKey, operationId,
        ...(action === "save" ? { remember: this.remember.checked } : {}),
      });
      if (generation !== this.generation) return;
      if (action === "check") {
        this.model.replaceChildren(...result.models.map(model => new Option(model.id, model.id)));
        if (this.compatible.model && result.models.some(m => m.id === this.compatible.model)) this.model.value = this.compatible.model;
        this.status.textContent = "Model list received. Choose a chat model, then save to connect.";
      } else this.status.textContent = result.message;
    } catch (error) {
      if (generation !== this.generation) return;
      failed = true;
      // The privileged handler returns curated, secret-free errors. Redact the
      // input again in case an unexpected bridge failure includes request data.
      const key = this.keyInput.value.trim();
      this.status.textContent = error instanceof Error ? (key ? error.message.split(key).join("[redacted]") : error.message).slice(0, 600) : "Connection failed. Try again.";
    } finally {
      if (generation === this.generation) {
        if (action !== "check" || failed) { this.keyInput.value = ""; this.remember.checked = false; }
        this.busy = false;
        this.operationId = null;
        this.controls();
        if (action !== "check") this.status.focus({ preventScroll: true });
      }
    }
  }
}
