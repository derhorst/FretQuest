FROM node:22-bookworm
RUN git --version && mkdir -p /workspaces/FretQuest/node_modules \
    && chown -R node:node /workspaces/FretQuest
WORKDIR /workspaces/FretQuest
USER node
