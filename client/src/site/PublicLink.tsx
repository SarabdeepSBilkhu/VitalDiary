import React from 'react';
import { navigatePublic } from './routes';

type PublicLinkProps = Omit<React.ComponentPropsWithoutRef<'a'>, 'href'> & { href: string };

export const PublicLink: React.FC<PublicLinkProps> = ({ href, onClick, target, download, ...props }) => {
  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      target ||
      download
    ) {
      return;
    }

    const destination = new URL(href, window.location.href);
    if (destination.origin !== window.location.origin) return;

    event.preventDefault();
    navigatePublic(`${destination.pathname}${destination.search}${destination.hash}`);
  };

  return <a {...props} href={href} target={target} download={download} onClick={handleClick} />;
};
