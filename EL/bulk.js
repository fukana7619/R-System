const gasUrl =
  "https://script.google.com/macros/s/AKfycbxYb_SOQDiw-k30HciJfRMQvIp66dhoddcJa7Rn7bipj_PTlS8K2UsHPJY3MhEiwMMAaA/exec";
const userId = localStorage.getItem("ra_user_id");
const password = localStorage.getItem("ra_user_password");

if (!userId || !password) {
  const currentUrl = encodeURIComponent(window.location.href);
  location.href = `../RA/RA-Login.html?backurl=${currentUrl}`;
}

const entryList = document.getElementById("entry-list");
const entryTemplate = document.getElementById("entry-template");
const addEntryButton = document.getElementById("add-entry-btn");
const submitButton = document.getElementById("submit-btn");
const entryCount = document.getElementById("entry-count");
const statusElement = document.getElementById("status");
const loadingOverlay = document.getElementById("loading-overlay");

function getToday() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function updateEntryNumbers() {
  const rows = entryList.querySelectorAll(".entry-row");
  entryCount.textContent = `${rows.length}件`;
  rows.forEach((row, index) => {
    row.querySelector(".entry-number").textContent = index + 1;
    row.querySelector(".remove-entry-btn").disabled = rows.length === 1;
    row.querySelectorAll(".form-group").forEach((group) => {
      const input = group.querySelector("input");
      const label = group.querySelector("label");
      input.id = `entry-${index + 1}-${input.classList[0]}`;
      label.htmlFor = input.id;
    });
  });
}

function addEntryRow() {
  const fragment = entryTemplate.content.cloneNode(true);
  const row = fragment.querySelector(".entry-row");
  row.querySelector(".entry-date").value = getToday();
  row.querySelector(".remove-entry-btn").addEventListener("click", () => {
    row.remove();
    updateEntryNumbers();
  });
  entryList.appendChild(fragment);
  updateEntryNumbers();
}

addEntryButton.addEventListener("click", addEntryRow);
addEntryRow();

document.getElementById("bulk-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;

  const rowElements = Array.from(entryList.querySelectorAll(".entry-row"));
  const rows = rowElements.map((row) => ({
    date: row.querySelector(".entry-date").value,
    income: Number(row.querySelector(".entry-income").value) || 0,
    expense: Number(row.querySelector(".entry-expense").value) || 0,
    usage: row.querySelector(".entry-usage").value.trim().replace(/,/g, "，"),
    content: row.querySelector(".entry-content").value.trim().replace(/,/g, "，"),
  }));

  if (rows.some((row) => !row.usage)) {
    statusElement.className = "error";
    statusElement.textContent = "用途を入力してください。";
    return;
  }

  statusElement.className = "";
  statusElement.textContent = `${rows.length}件を一括送信中...`;
  loadingOverlay.style.display = "flex";
  submitButton.disabled = true;
  addEntryButton.disabled = true;
  entryList.querySelectorAll(".remove-entry-btn").forEach((button) => {
    button.disabled = true;
  });

  try {
    const response = await fetch(gasUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        id: userId,
        password,
        cmd: "enterlines",
        option: "last",
        sheet: userId,
        rows,
      }),
    });
    const result = await response.text();
    const [resultStatus, resultCount] = result.split(",");

    if (!response.ok || resultStatus !== "OK") {
      statusElement.className = "error";
      statusElement.textContent = `GASからエラーが返されました: ${result || `HTTP ${response.status}`}`;
      return;
    }

    if (Number(resultCount) !== rows.length) {
      statusElement.className = "error";
      statusElement.textContent =
        `GASの応答件数が入力件数と一致しません (${result})。シートを確認してください。`;
      return;
    }

    statusElement.className = "success";
    statusElement.textContent = `${rows.length}件の記録を送信しました。`;
    entryList.replaceChildren();
    addEntryRow();
  } catch (error) {
    console.error(error);
    statusElement.className = "error";
    statusElement.textContent =
      `通信に失敗しました: ${error.message}。送信結果が不明なため、シートを確認してから再送してください。入力内容は保持しています。`;
  } finally {
    loadingOverlay.style.display = "none";
    submitButton.disabled = false;
    addEntryButton.disabled = false;
    updateEntryNumbers();
  }
});
