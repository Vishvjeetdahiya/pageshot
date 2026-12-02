const faqItems = Array.from(document.querySelectorAll('.faq-item'));
const btnExpandAll = document.getElementById('btn-expand-all');
const btnCollapseAll = document.getElementById('btn-collapse-all');

btnExpandAll?.addEventListener('click', () => {
  faqItems.forEach((item) => {
    item.open = true;
  });
});

btnCollapseAll?.addEventListener('click', () => {
  faqItems.forEach((item) => {
    item.open = false;
  });
});
