document.querySelectorAll('form[action="/cart"]').forEach((form) => {
  form.addEventListener("submit", () => {
    const button = form.querySelector("button");
    if (button) button.textContent = "Adding…";
  });
});
