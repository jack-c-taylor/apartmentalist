document.querySelectorAll("#suspect-table td").forEach((x) => {
  x.addEventListener("click", function (y) {
    if (x.classList.contains("press-g")) {
      x.classList.remove("press-g");
      x.classList.add("press-r");
    } else if (x.classList.contains("press-r")) {
      x.classList.remove("press-r");
    } else {
      x.classList.add("press-g");
    }
  });
});
