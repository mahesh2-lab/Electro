"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CircuitBoard, Monitor, RotateCw, X } from "lucide-react";
import { Modal } from "./ui/modal";
import {
  rememberSmallScreenAcknowledgement,
  shouldShowSmallScreenWarning,
  subscribeToScreenSize,
} from "../utils/smallScreenWarning";
import styles from "./SmallScreenWarning.module.css";

export function SmallScreenWarning() {
  const smallScreen = useSyncExternalStore(
    subscribeToScreenSize,
    shouldShowSmallScreenWarning,
    () => false,
  );
  const [dismissed, setDismissed] = useState(false);

  const proceed = () => {
    rememberSmallScreenAcknowledgement();
    setDismissed(true);
  };

  return (
    <Modal
      open={smallScreen && !dismissed}
      onClose={proceed}
      labelledBy="small-screen-title"
      describedBy="small-screen-description"
      className={`cb-modal ${styles.dialog}`}
    >
      <div className={styles.content}>
        <div className={styles.top}>
          <span className={styles.symbol}><CircuitBoard size={25} aria-hidden="true" /></span>
          <button type="button" className={styles.close} aria-label="Dismiss small screen warning" onClick={proceed}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <h2 id="small-screen-title">Are you sure your thumbs are ready?</h2>
        <p id="small-screen-description">Big circuits, tiny screen. Wiring electronics on a phone can feel like soldering with oven mitts.</p>
        <div className={styles.advice}>
          <Monitor size={20} aria-hidden="true" />
          <span>Cirkit works best on a desktop or laptop.</span>
          <RotateCw size={18} aria-hidden="true" />
          <span>On a tablet? Try turning it sideways for more room.</span>
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={proceed} data-initial-focus>Continue anyway</button>
          <Link className={styles.secondary} href="/" prefetch={false}>Back to website</Link>
        </div>
      </div>
    </Modal>
  );
}
