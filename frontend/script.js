const edgesInput = document.getElementById("edgesInput");
const submitBtn = document.getElementById("submitBtn");
const clearBtn = document.getElementById("clearBtn");
const statusMessage = document.getElementById("statusMessage");
const responseRoot = document.getElementById("responseRoot");
const apiBaseInput = document.getElementById("apiBase");

function buildDataArray(rawText) {
  return rawText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function clearCards() {
  responseRoot.innerHTML = "";
}

function addCard(title, value) {
  const card = document.createElement("div");
  card.className = "card";

  const heading = document.createElement("h3");
  heading.textContent = title;

  const pre = document.createElement("pre");
  pre.className = "pre";
  pre.textContent = typeof value === "string" ? value : JSON.stringify(value, null, 2);

  card.appendChild(heading);
  card.appendChild(pre);
  responseRoot.appendChild(card);
}

async function runRequest() {
  const apiBase = apiBaseInput.value.trim().replace(/\/$/, "");
  const data = buildDataArray(edgesInput.value);

  if (!apiBase) {
    statusMessage.textContent = "Please enter backend URL.";
    return;
  }

  statusMessage.textContent = "Calling API...";
  submitBtn.disabled = true;
  clearCards();

  try {
    const response = await fetch(`${apiBase}/bfhl`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data })
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || "Backend request failed");
    }

    statusMessage.textContent = `Done. ${payload.hierarchies?.length || 0} hierarchy block(s) received.`;

    addCard("Profile", {
      user_id: payload.user_id,
      email_id: payload.email_id,
      college_roll_number: payload.college_roll_number
    });
    addCard("Hierarchies", payload.hierarchies);
    addCard("Invalid Entries", payload.invalid_entries);
    addCard("Duplicate Edges", payload.duplicate_edges);
    addCard("Summary", payload.summary);
  } catch (error) {
    statusMessage.textContent = `API error: ${error.message}`;
    addCard("Error", {
      message: error.message,
      hint: "Check backend server URL and make sure backend is running."
    });
  } finally {
    submitBtn.disabled = false;
  }
}

submitBtn.addEventListener("click", runRequest);
clearBtn.addEventListener("click", () => {
  edgesInput.value = "";
  clearCards();
  statusMessage.textContent = "Cleared.";
});
