// The merchant's window: opening it, listing the wares with prices, and buying (click or number keys).
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { game } from '../state';
import { damageNumber } from '../fx';
import { progress, spendGold } from '../progress';
import { byId } from '../ui';
import { WARES } from './shop-wares';

// ======================================================================
// Merchant
// ======================================================================
const shopEl = byId('shop');
const shopList = byId('shop-list');
const shopGold = byId('shop-gold');
export const shopState = {
  isOpen: false,
  name: 'Merchant',
  justOpened: false, // the key that opened a menu must not also close it
};

export function openShop(name: string) {
  shopState.name = name;
  shopState.isOpen = true;
  shopState.justOpened = true;
  game.mode = 'menu';
  shopEl.classList.remove('hidden');
  shopEl.classList.remove('opening');
  void shopEl.offsetWidth;
  shopEl.classList.add('opening');
  document.exitPointerLock?.();
  drawShop();
  sfx.open();
}
export function closeShop() {
  shopState.isOpen = false;
  shopEl.classList.add('hidden');
  sfx.close();
  if (game.mode === 'menu') game.mode = 'play';
}
function drawShop() {
  byId('shop-name').textContent = shopState.name;
  byId('shop-keys').textContent = `1–${WARES.length}`; // one number key per row
  shopGold.textContent = String(progress.gold);
  shopList.innerHTML = '';
  WARES.forEach((ware, i) => {
    const unavailableReason = ware.unavailableReason();
    const price = ware.price();
    const isTooPoor = !unavailableReason && progress.gold < price;
    const row = document.createElement('button');
    row.className = `ware${unavailableReason || isTooPoor ? ' off' : ''}`;
    row.innerHTML = `<kbd>${i + 1}</kbd><div><b>${ware.name}</b><small>${ware.desc}</small></div><em>${unavailableReason ?? (ware.earn ? `+${ware.earn()}<i></i>` : `${price}<i></i>`)}</em>`;
    row.addEventListener('click', () => buy(i));
    shopList.appendChild(row);
  });
}
export function buy(i: number) {
  const ware = WARES[i];
  if (!ware || ware.unavailableReason()) {
    if (ware) sfx.error();
    return;
  }
  if (!spendGold(ware.price())) {
    sfx.error();
    shopEl.classList.remove('shake');
    void shopEl.offsetWidth;
    shopEl.classList.add('shake');
    return;
  }
  ware.buy();
  sfx.shop();
  damageNumber(game.player.position.clone().add(new THREE.Vector3(0, 2.3, 0)), ware.name, 'gold');
  drawShop();
}
