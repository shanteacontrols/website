SHELL             := /bin/bash
INSTALL_INDICATOR := .installed

.DEFAULT_GOAL := dev

$(INSTALL_INDICATOR): package.json package-lock.json Gemfile Gemfile.lock
	@bundle install && \
	npm install
	@touch .installed

install: $(INSTALL_INDICATOR)

dev: $(INSTALL_INDICATOR)
	@bundle exec gulp

prod: $(INSTALL_INDICATOR)
	@bundle exec gulp prod

deploy: prod
	@npx --yes wrangler@4.128.0 pages deploy _site/deploy --project-name shanteacontrols --branch master

sources: $(INSTALL_INDICATOR)
	@node scripts/import-sources.js --update

boards: sources

post:
	@title="$(TITLE)"; \
	if [[ -z "$$title" ]]; then \
		echo 'Usage: make post TITLE="Post title"'; \
		exit 1; \
	fi; \
	date=$$(date +"%Y-%m-%d"); \
	time=$$(date +"%H:%M"); \
	filename="_posts/$${date}-$${title}.md"; \
	printf '%s\n' \
		'---' \
		'layout: post' \
		"title: \"$$title\"" \
		"date: $$date $$time" \
		'categories: [News]' \
		'tags: [news]' \
		'image: "post_default_header.jpg"' \
		'comments: true' \
		'---' \
		'' > "$$filename"; \
	echo "Created $$filename"

.PHONY: install dev prod deploy sources boards post
