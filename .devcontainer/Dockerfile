FROM node:22-bookworm
RUN git --version && mkdir -p /workspaces/Fretted/node_modules \
    && chown -R node:node /workspaces/Fretted
WORKDIR /workspaces/Fretted
USER node
