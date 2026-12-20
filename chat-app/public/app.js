const chatList = document.getElementById("chatList");
const promptForm = document.getElementById("promptForm");
const promptInput = document.getElementById("promptInput");
const sendButton = document.getElementById("sendButton");
const modelSelect = document.getElementById("modelSelect");
const clearChatButton = document.getElementById("clearChatButton");
const characterCount = document.getElementById("characterCount");
const turnCount = document.getElementById("turnCount");

function updateTurnCount() {
  const total = chatList.querySelectorAll(".chat-turn").length;
  turnCount.textContent = `${total} ${total === 1 ? "message" : "messages"}`;
  clearChatButton.disabled = total === 0;
}

function formatTime(dateValue) {
  const date = dateValue ? new Date(dateValue) : new Date();
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function makeAvatar(kind) {
  const avatar = document.createElement("div");
  avatar.className = `avatar ${kind}-avatar`;
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = kind === "user" ? "Y" : "✦";
  return avatar;
}

function renderMarkdown(element, sourceText) {
  const safeText = String(sourceText ?? "");
  if (window.marked && window.DOMPurify) {
    element.innerHTML = DOMPurify.sanitize(marked.parse(safeText, { breaks: true, gfm: true }));
  } else {
    element.textContent = safeText;
  }
}

function createChatTurn({ prompt, answer = "", model = "Gemini", createdAt = new Date(), pending = false }) {
  const turn = document.createElement("article");
  turn.className = "chat-turn";

  const userRow = document.createElement("div");
  userRow.className = "message-row user-row";
  const userWrap = document.createElement("div");
  userWrap.className = "message-content-wrap";
  const userMeta = document.createElement("div");
  userMeta.className = "message-meta";
  const userName = document.createElement("span");
  userName.textContent = "You";
  const userTime = document.createElement("time");
  userTime.textContent = formatTime(createdAt);
  userMeta.append(userName, userTime);
  const userMessage = document.createElement("div");
  userMessage.className = "user-message";
  userMessage.textContent = prompt;
  userWrap.append(userMeta, userMessage);
  userRow.append(userWrap, makeAvatar("user"));

  const assistantRow = document.createElement("div");
  assistantRow.className = "message-row assistant-row";
  const assistantWrap = document.createElement("div");
  assistantWrap.className = "message-content-wrap";
  const assistantMeta = document.createElement("div");
  assistantMeta.className = "message-meta";
  const assistantName = document.createElement("span");
  assistantName.textContent = "Clarity";
  const modelName = document.createElement("span");
  modelName.className = "model-used";
  modelName.textContent = model;
  assistantMeta.append(assistantName, modelName);
  const assistantMessage = document.createElement("div");
  assistantMessage.className = "assistant-message markdown-body";

  if (pending) {
    const pendingLabel = document.createElement("span");
    pendingLabel.className = "pending-message";
    pendingLabel.textContent = "Thinking";
    const dots = document.createElement("span");
    dots.className = "pending-dots";
    for (let index = 0; index < 3; index += 1) {
      dots.append(document.createElement("i"));
    }
    pendingLabel.append(dots);
    assistantMessage.append(pendingLabel);
  } else {
    renderMarkdown(assistantMessage, answer);
  }

  assistantWrap.append(assistantMeta, assistantMessage);
  assistantRow.append(makeAvatar("assistant"), assistantWrap);
  turn.append(userRow, assistantRow);

  return { turn, assistantMessage, modelName };
}

function showEmptyState() {
  const emptyState = document.getElementById("emptyState");
  if (emptyState) emptyState.hidden = chatList.querySelectorAll(".chat-turn").length > 0;
}

function scrollToLatest() {
  window.requestAnimationFrame(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
  });
}

function resizeComposer() {
  promptInput.style.height = "auto";
  promptInput.style.height = `${Math.min(promptInput.scrollHeight, 180)}px`;
  characterCount.textContent = `${promptInput.value.length.toLocaleString()} / 6000`;
}

function showError(message) {
  let alert = document.getElementById("chatError");
  if (!alert) {
    alert = document.createElement("div");
    alert.id = "chatError";
    alert.className = "notice notice-error chat-error";
    alert.setAttribute("role", "alert");
    const icon = document.createElement("span");
    icon.className = "notice-icon";
    icon.textContent = "!";
    const content = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = "Message not sent";
    const body = document.createElement("p");
    body.id = "chatErrorText";
    content.append(title, body);
    alert.append(icon, content);
    document.querySelector(".conversation-panel").before(alert);
  }
  document.getElementById("chatErrorText").textContent = message;
}

function clearError() {
  document.getElementById("chatError")?.remove();
}

promptInput.addEventListener("input", resizeComposer);
promptInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    promptForm.requestSubmit();
  }
});

// Suggested starter prompts are copied into the composer, not sent automatically.
document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.addEventListener("click", () => {
    promptInput.value = button.dataset.prompt || "";
    resizeComposer();
    promptInput.focus();
  });
});

// Parse saved assistant replies as Markdown after the HTML has been safely escaped by EJS.
document.querySelectorAll(".assistant-message").forEach((element) => {
  renderMarkdown(element, element.textContent);
});

promptForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const prompt = promptInput.value.trim();
  if (!prompt || sendButton.disabled) return;

  clearError();
  const chosenModel = modelSelect.value;
  const pendingTurn = createChatTurn({
    prompt,
    model: chosenModel,
    pending: true,
  });

  document.getElementById("emptyState")?.remove();
  chatList.append(pendingTurn.turn);
  updateTurnCount();
  scrollToLatest();

  promptInput.value = "";
  resizeComposer();
  sendButton.disabled = true;
  sendButton.querySelector(".send-label").textContent = "...";

  try {
    const response = await fetch("/new", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        Accept: "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: new URLSearchParams({ prompt, model: chosenModel }),
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "The message could not be sent.");
    }

    pendingTurn.modelName.textContent = result.chat.model;
    renderMarkdown(pendingTurn.assistantMessage, result.chat.ai_response);
    clearChatButton.disabled = false;
    scrollToLatest();
  } catch (error) {
    pendingTurn.assistantMessage.textContent = "I could not generate a reply. Your message is still visible above; please try again.";
    showError(error.message || "Something went wrong. Please try again.");
  } finally {
    sendButton.disabled = false;
    sendButton.querySelector(".send-label").textContent = "Send";
    promptInput.focus();
  }
});

clearChatButton.addEventListener("click", async () => {
  const hasMessages = chatList.querySelector(".chat-turn");
  if (!hasMessages || clearChatButton.disabled) return;

  const confirmed = window.confirm("Clear the entire saved conversation? The AI will no longer use these messages as memory.");
  if (!confirmed) return;

  clearChatButton.disabled = true;
  try {
    const response = await fetch("/clear", {
      method: "POST",
      headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not clear the conversation.");

    chatList.innerHTML = `
      <div class="empty-state" id="emptyState">
        <div class="empty-symbol" aria-hidden="true">✦</div>
        <h3>What would you like to figure out?</h3>
        <p>Your conversation is clear. Start with a new question below.</p>
      </div>`;
    clearError();
    updateTurnCount();
  } catch (error) {
    showError(error.message || "Could not clear the conversation.");
    clearChatButton.disabled = false;
  }
});

resizeComposer();
updateTurnCount();
showEmptyState();
