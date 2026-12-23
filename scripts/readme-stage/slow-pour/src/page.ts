import { plans } from "./plans.ts";

export const page = () => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Slow Pour, coffee by post</title>
<style>
  * { box-sizing: border-box }
  body { margin: 0; font: 16px/1.5 system-ui, sans-serif; background: #f5efe6; color: #2b1d14 }
  header { display: flex; justify-content: space-between; align-items: center; padding: 22px 40px }
  header b { font: 600 21px Georgia, serif }
  nav { display: flex; gap: 22px; color: #7a6656; font-size: 14px }
  main { padding: 34px 40px 120px; max-width: 760px; margin: auto }
  h1 { font: 400 44px/1.1 Georgia, serif; letter-spacing: -.01em; margin: 0 0 12px }
  .lead { color: #6b5748; margin: 0 0 30px; max-width: 44ch }
  .plans { display: grid; grid-template-columns: 1fr 1fr; gap: 16px }
  .plan { background: #fffaf3; border: 2px solid transparent; border-radius: 18px; padding: 26px 24px }
  .plan.on { border-color: #b4532a }
  .plan h2 { font: 400 23px Georgia, serif; margin: 0 }
  .price { font-size: 38px; font-weight: 600; letter-spacing: -.02em; margin: 10px 0 0 }
  .price small { font-size: 15px; font-weight: 400; color: #7a6656; letter-spacing: 0 }
  .note { color: #b4532a; font-weight: 500; margin: 4px 0 22px }
  button { width: 100%; font: 600 15px system-ui, sans-serif; padding: 13px; border-radius: 12px; border: 1px solid #d9c8b4; background: none; color: inherit }
  .on button { background: #b4532a; border-color: #b4532a; color: #fff }
  .bags { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 34px }
  .bag { border-radius: 14px; padding: 88px 16px 14px; color: #fff; font-size: 14px }
  .bag b { display: block; font: 400 19px Georgia, serif }
  footer { position: fixed; inset: auto 0 0; background: #2b1d14; color: #f5efe6; padding: 18px 40px; display: flex; justify-content: space-between }
  footer[hidden] { display: none }
  footer span { color: #cbb8a4 }
</style>
<header><b>Slow Pour</b><nav><span>Coffees</span><span>Plans</span><span>Gifts</span></nav></header>
<main>
  <h1>Coffee worth waiting for</h1>
  <p class="lead">One bag a month, roasted the day before it leaves us.</p>
  <div class="plans">${plans.map((plan) => `
    <section class="plan">
      <h2>${plan.name}</h2>
      <p class="price">£${plan.pounds} <small>a ${plan.every}</small></p>
      <p class="note">${plan.note}</p>
      <button data-say="£${plan.pounds} a ${plan.every}">Choose ${plan.name.toLowerCase()}</button>
    </section>`).join("")}
  </div>
  <div class="bags">
    <div class="bag" style="background:#8a3b22"><b>Red Kettle</b>Plum, cocoa</div>
    <div class="bag" style="background:#55623f"><b>Hillside</b>Pear, honey</div>
    <div class="bag" style="background:#2f4858"><b>Long Night</b>Fig, walnut</div>
  </div>
</main>
<footer hidden><b></b><span>First bag leaves on Monday</span></footer>
<script>
  for (const button of document.querySelectorAll("button")) button.onclick = () => {
    for (const plan of document.querySelectorAll(".plan")) plan.classList.toggle("on", plan.contains(button));
    document.querySelector("footer").hidden = false;
    document.querySelector("footer b").textContent = button.dataset.say;
  };
</script>
</html>`;
