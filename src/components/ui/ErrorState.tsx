import Link from "next/link";
import { ArrowLeft, CircleAlert, FileQuestion, RefreshCw, X } from "lucide-react";
import { Button } from "./button";
import "../../styles/ui-primitives.css";
import "../../styles/loaders.css";
import styles from "./ErrorState.module.css";

interface ErrorStateProps {
  title: string;
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  backHref?: string;
  backLabel?: string;
  reference?: string;
  fullPage?: boolean;
  notFound?: boolean;
  heading?: "h1" | "h2";
  children?: React.ReactNode;
}

export function ErrorState({
  title, message, onRetry, retrying = false, backHref,
  backLabel = "Go back", reference, fullPage, notFound, heading: Heading = "h2", children,
}: ErrorStateProps) {
  const Icon = notFound ? FileQuestion : CircleAlert;
  return (
    <section className={`cb-app-state ${styles.state}${fullPage ? ` ${styles.fullPage}` : ""}`} role={notFound ? undefined : "alert"}>
      <div className={styles.content}>
        <Icon className={styles.symbol} size={26} strokeWidth={1.75} aria-hidden="true" />
        <div className={styles.copy}>
          <Heading className={styles.title}>{title}</Heading>
          <p className={styles.message}>{message}</p>
          {reference && <p className={styles.reference}>Error reference: <code>{reference}</code></p>}
          {(onRetry || backHref || children) && (
            <div className={styles.actions}>
              {onRetry && (
                <Button type="button" variant="circuitbench" size="auto" className="cb-dash-button primary" loading={retrying} loadingLabel="Trying again" loaderVariant="inverse" onClick={onRetry}>
                  <RefreshCw size={15} aria-hidden="true" />Try again
                </Button>
              )}
              {backHref && (
                <Button asChild variant="circuitbench" size="auto" className={`cb-dash-button ${onRetry ? "subtle" : "primary"}`}>
                  <Link href={backHref} prefetch={false}><ArrowLeft size={15} aria-hidden="true" />{backLabel}</Link>
                </Button>
              )}
              {children}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

interface ErrorNoticeProps {
  message: string;
  title?: string;
  id?: string;
  onRetry?: () => void;
  retrying?: boolean;
  onDismiss?: () => void;
  compact?: boolean;
  className?: string;
}

export function ErrorNotice({ message, title, id, onRetry, retrying, onDismiss, compact, className }: ErrorNoticeProps) {
  return (
    <div id={id} role="alert" className={`${styles.notice}${compact ? ` ${styles.compact}` : ""}${className ? ` ${className}` : ""}`}>
      <CircleAlert className={styles.noticeIcon} size={16} aria-hidden="true" />
      <div className={styles.noticeText}>{title && <strong>{title}</strong>}<span>{message}</span></div>
      {onRetry && (
        <Button type="button" variant="circuitbench" size="auto" className={`cb-dash-button subtle ${styles.noticeButton}`} onClick={onRetry} loading={retrying} loadingLabel="Retrying">Retry</Button>
      )}
      {onDismiss && (
        <Button type="button" variant="circuitbench" size="auto" className={`cb-dash-button subtle ${styles.noticeButton} ${styles.dismiss}`} onClick={onDismiss} aria-label="Dismiss error"><X size={15} aria-hidden="true" /></Button>
      )}
    </div>
  );
}
