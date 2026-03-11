# Build stage
FROM node:18-alpine as build

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy source code
COPY . .

# Build the app
RUN npm run build

# Production stage
FROM nginx:alpine

# Switch to root to make changes
USER root

# Create nginx user and set up directories for OpenShift compatibility
RUN chgrp -R 0 /var/cache/nginx /var/run /var/log/nginx /usr/share/nginx/html && \
    chmod -R g+rwX /var/cache/nginx /var/run /var/log/nginx /usr/share/nginx/html && \
    # Remove default configs
    rm -rf /etc/nginx/conf.d/* && \
    # Create /tmp subdirectories for nginx
    mkdir -p /tmp/client_temp /tmp/proxy_temp /tmp/fastcgi_temp /tmp/uwsgi_temp /tmp/scgi_temp && \
    chgrp -R 0 /tmp && \
    chmod -R g+rwX /tmp

# Copy built assets from build stage
COPY --from=build /app/dist /usr/share/nginx/html

# Copy nginx configuration (replaces main nginx.conf)
COPY nginx.conf /etc/nginx/nginx.conf

# Ensure files are readable by group 0
RUN chmod -R g+r /usr/share/nginx/html && \
    chmod g+r /etc/nginx/nginx.conf

# OpenShift runs as random UID, but group 0 (root group)
# This ensures the container works with arbitrary UIDs
USER 1001

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
