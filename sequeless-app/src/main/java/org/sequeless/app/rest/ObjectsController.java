package org.sequeless.app.rest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.net.URI;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.query.ObjectQueryService;
import org.sequeless.app.query.related.RelatedObjects;
import org.sequeless.expression.api.ExpressionPort;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.TriggerKind;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.spi.object.BusinessObject;
import org.sequeless.spi.object.Page;
import org.sequeless.spi.query.ObjectView;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.store.api.ObjectState;
import org.sequeless.store.core.api.BrowseQuery;
import org.sequeless.store.core.api.BusinessObjectService;
import org.sequeless.store.core.api.TransitionService;
import org.sequeless.store.core.api.TypeNotFoundException;
import org.sequeless.store.core.statemachine.StateMachineInterpreter;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

/**
 * Exposes {@link BusinessObjectService} and {@link ObjectQueryService} over HTTP: browse/read/add/edit/delete against {@code
 * /objects/{type}} and {@code /objects/{type}/{id}}, per plan.md §8. Also exposes {@link
 * TransitionService} over HTTP: {@code GET .../transitions} ({@link #transitions}) and {@code POST
 * .../transitions/{name}} ({@link #fireTransition}), per plan.md §8's state-machine addendum —
 * {@code GET} reads availability computed the same way the {@code POST} write path itself decides
 * whether the named transition may fire, via the shared {@link StateMachineInterpreter}.
 *
 * <p>{@code type} accepts a short name or a full IRI, the same as {@link TypesController} — passed
 * straight through to {@link BusinessObjectService}, which does all resolution, the same
 * thin-shim idiom {@link TypesController} and {@link WhoAmIController} establish. Property keys in
 * a request body may likewise be a short name or a full IRI ({@code ValueCoercer}'s own contract),
 * so this controller does no key translation on the way in — only the response mapper ({@link
 * ObjectPropertyMapper}) translates a stored object's full-IRI-keyed properties back to short
 * names, using the current request's resolved {@link TypeDefinition} (fetched once per request via
 * {@link MetaModelService#describeType}).
 *
 * <p><b>{@code PUT} version resolution</b> (plan.md §8, implemented exactly): {@link
 * BusinessObjectService#edit} requires a single, non-optional {@code long expectedVersion}, so this
 * controller must resolve one from two possible sources — {@link UpdateObjectRequest#version()}
 * and the {@code If-Match} header — before it can call in:
 *
 * <ul>
 *   <li>neither present → {@link PreconditionRequiredException} → HTTP 428
 *   <li>both present but disagreeing → {@link PreconditionMismatchException} → HTTP 400
 *   <li>the resolved version is below 1 → {@link InvalidVersionException} → HTTP 400
 *   <li>otherwise → whichever one is present
 * </ul>
 *
 * <p>An {@code If-Match} header value arrives quoted per HTTP ETag syntax (e.g. {@code "1"});
 * {@link #stripQuotes} removes the surrounding quotes before parsing. {@code DELETE} resolves its
 * version the same way, with the {@code version} query parameter in place of the body version.
 *
 * <p>Every method scopes its call to {@link TenantId#DEFAULT} and {@link Principal#ANONYMOUS}, for
 * the same reason {@link TypesController} does: no inbound identity provider is wired up yet.
 */
@RestController
public class ObjectsController {

    private final BusinessObjectService businessObjectService;
    private final ObjectQueryService objectQueryService;
    private final MetaModelService metaModelService;
    private final TransitionService transitionService;
    private final ExpressionPort expressionPort;
    private final RelatedObjects relatedObjects;
    private final ReferenceAnnotator referenceAnnotator;

    /**
     * @param businessObjectService the command use case this controller delegates add, edit and delete to; must not be
     *     {@code null}
     * @param objectQueryService the query use case this controller delegates browse and read to; must not be {@code
     *     null}
     * @param metaModelService the use case consulted for the current request's resolved {@link
     *     TypeDefinition}, used only to render the response's property names; must not be {@code
     *     null}
     * @param transitionService the use case {@link #fireTransition} delegates to; must not be
     *     {@code null}
     * @param expressionPort the port {@link #transitions} evaluates transition guards through, via
     *     a fresh {@link StateMachineInterpreter} built per request, exactly as {@link
     *     org.sequeless.store.core.usecase.DefaultTransitionService} does internally on the write path;
     *     must not be {@code null}
     * @param relatedObjects the use case that reads the objects named by {@code expand}; must not be {@code null}
     * @param referenceAnnotator the annotator that fills the references of the related objects in one call; must not
     *     be {@code null}
     * @throws NullPointerException if any argument is {@code null}
     */
    public ObjectsController(
            BusinessObjectService businessObjectService,
            ObjectQueryService objectQueryService,
            MetaModelService metaModelService,
            TransitionService transitionService,
            ExpressionPort expressionPort,
            RelatedObjects relatedObjects,
            ReferenceAnnotator referenceAnnotator) {
        this.businessObjectService =
                Objects.requireNonNull(businessObjectService, "businessObjectService must not be null");
        this.objectQueryService = Objects.requireNonNull(objectQueryService, "objectQueryService must not be null");
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
        this.transitionService = Objects.requireNonNull(transitionService, "transitionService must not be null");
        this.expressionPort = Objects.requireNonNull(expressionPort, "expressionPort must not be null");
        this.relatedObjects = Objects.requireNonNull(relatedObjects, "relatedObjects must not be null");
        this.referenceAnnotator = Objects.requireNonNull(referenceAnnotator, "referenceAnnotator must not be null");
    }

    /**
     * @param type the type's short name or full IRI
     * @param page the 0-based page number; defaults to 0
     * @param size the requested page size; defaults to 20; capped at 200 (never rejected outright)
     * @param q a free-text search term, matched against the type's {@code sq:searchable}
     *     properties, or {@code null}/blank for no text search
     * @param sort comma-separated sort keys; a leading {@code -} means descending, e.g. {@code
     *     sort=-priority,dueDate}; {@code null}/blank for no explicit sort
     * @param facets comma-separated property short names (or full IRIs) to compute facet counts
     *     for; {@code null}/blank for no facets
     * @param filter a filter-language expression, or {@code null}/blank for none; combines with the {@code
     *     filter[<property>][<op>]} clauses and {@code q} by AND
     * @param expand comma-separated relationship short names whose related objects each item carries, at most three;
     *     {@code null}/blank for none
     * @param allParams every query parameter on the request, used only to pick out {@code
     *     filter[<property>][<op>]=<value>} clauses (see {@link #parseFilters})
     * @return the matching page, rendered as {@link QueryResultResponse}
     */
    @Operation(summary = "List objects of a type, filtered, sorted, faceted, and free-text searched")
    @ApiResponse(responseCode = "200", description = "The requested page")
    @ApiResponse(
            responseCode = "400",
            description = "An invalid filter/sort/facet property or operator",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @GetMapping("/objects/{type}")
    public QueryResultResponse browse(
            @PathVariable("type") String type,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "20") int size,
            @Parameter(description = "Free-text search, matched against the type's sq:searchable properties")
                    @RequestParam(name = "q", required = false)
                    String q,
            @Parameter(
                            description = "Comma-separated sort keys; a leading '-' means descending, e.g."
                                    + " sort=-priority,dueDate")
                    @RequestParam(name = "sort", required = false)
                    String sort,
            @Parameter(description = "Comma-separated property short names to compute facet counts for")
                    @RequestParam(name = "facets", required = false)
                    String facets,
            @Parameter(
                            description = "Filter-language expression, e.g. status is 'OPEN' or assignedTo.name is"
                                    + " 'Ada'; combines with filter[...] and q by AND")
                    @RequestParam(name = "filter", required = false)
                    String filter,
            @Parameter(
                            description = "Comma-separated relationship short names; each item carries its related"
                                    + " objects under related, at most three names")
                    @RequestParam(name = "expand", required = false)
                    String expand,
            @Parameter(
                            description = "Filter clauses as filter[<property>][<op>]=<value>, repeatable; <op> is"
                                    + " one of eq, ne, in, lt, lte, gt, gte, contains, startswith, isnull,"
                                    + " notnull (case-insensitive); multiple filters AND together, including"
                                    + " multiple filters on the same property (e.g."
                                    + " dueDate[gte]=...&dueDate[lte]=... for a range); 'in' takes a"
                                    + " comma-separated value; 'isnull'/'notnull' ignore any value. The filter"
                                    + " parameter combines with these by AND")
                    @RequestParam
                    MultiValueMap<String, String> allParams) {
        Scope scope = currentScope();
        int effectiveSize = Math.min(size, 200);
        List<BrowseQuery.Filter> filters = parseFilters(allParams);
        List<BrowseQuery.SortKey> sortKeys = parseSort(sort);
        List<String> facetNames = parseCommaList(facets);
        BrowseQuery browseQuery = new BrowseQuery(
                filters,
                Optional.ofNullable(q).filter(s -> !s.isBlank()),
                sortKeys,
                new Page(page, effectiveSize),
                facetNames);
        QueryResult result = objectQueryService.browse(
                scope, type, browseQuery, Optional.ofNullable(filter).filter(text -> !text.isBlank()));
        TypeDefinition requestType = metaModelService.describeType(scope, type).type();
        QueryResultResponse response = QueryResultResponse.from(result, requestType, page, effectiveSize);
        List<String> names = parseExpand(expand);
        if (names.isEmpty()) {
            return response;
        }
        Map<UUID, Map<String, List<BusinessObjectResponse>>> related =
                relatedResponses(scope, requestType, result.items(), names);
        List<BusinessObjectResponse> items = response.items().stream()
                .map(item -> item.withRelated(related.getOrDefault(item.id(), Map.of())))
                .toList();
        return new QueryResultResponse(
                items,
                response.page(),
                response.size(),
                response.totalItems(),
                response.totalPages(),
                response.facets());
    }

    private static final Pattern FILTER_KEY = Pattern.compile("filter\\[([^\\]]+)\\]\\[([^\\]]+)\\]");

    /**
     * Picks {@code filter[<property>][<op>]=<value>} entries out of every query parameter on the
     * request. {@code page}/{@code size}/{@code q}/{@code sort}/{@code facets} are all bound to
     * their own {@code @RequestParam} arguments already, but Spring still hands every parameter to
     * this {@link MultiValueMap} too — they are simply skipped here, since none of them matches
     * {@link #FILTER_KEY}.
     *
     * @param allParams every query parameter on the request; must not be {@code null}
     * @return one {@link BrowseQuery.Filter} per matching {@code key=value} pair, in encounter
     *     order; a property repeated with the same or different operators yields one filter per
     *     occurrence, which {@link BrowseQuery} itself ANDs together (e.g. a {@code gte}/{@code
     *     lte} range on the same property)
     */
    private static List<BrowseQuery.Filter> parseFilters(MultiValueMap<String, String> allParams) {
        List<BrowseQuery.Filter> filters = new ArrayList<>();
        for (Map.Entry<String, List<String>> entry : allParams.entrySet()) {
            Matcher matcher = FILTER_KEY.matcher(entry.getKey());
            if (!matcher.matches()) {
                continue;
            }
            String property = matcher.group(1);
            String operator = matcher.group(2);
            for (String value : entry.getValue()) {
                filters.add(new BrowseQuery.Filter(property, operator, Optional.of(value)));
            }
        }
        return filters;
    }

    /**
     * @param sort comma-separated sort keys, a leading {@code -} meaning descending; {@code null}
     *     or blank for no sort
     * @return one {@link BrowseQuery.SortKey} per token, in the order given; empty if {@code sort}
     *     is {@code null}/blank
     */
    private static List<BrowseQuery.SortKey> parseSort(String sort) {
        if (sort == null || sort.isBlank()) {
            return List.of();
        }
        List<BrowseQuery.SortKey> sorts = new ArrayList<>();
        for (String token : sort.split(",")) {
            String trimmed = token.trim();
            if (trimmed.startsWith("-")) {
                sorts.add(new BrowseQuery.SortKey(trimmed.substring(1), "desc"));
            } else {
                sorts.add(new BrowseQuery.SortKey(trimmed, "asc"));
            }
        }
        return sorts;
    }

    /**
     * @param value a comma-separated list, or {@code null}/blank for none
     * @return {@code value}'s comma-separated tokens, trimmed, with any blank tokens dropped;
     *     empty if {@code value} is {@code null}/blank
     */
    private static List<String> parseCommaList(String value) {
        if (value == null || value.isBlank()) {
            return List.of();
        }
        return Arrays.stream(value.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    /**
     * @param expand the {@code expand} parameter, or {@code null}/blank for none
     * @return the relationship short names it names, trimmed and de-duplicated in the order given; empty if {@code
     *     expand} is {@code null}/blank
     */
    private static List<String> parseExpand(String expand) {
        return parseCommaList(expand).stream().distinct().toList();
    }

    /**
     * Reads the related objects of {@code rows} and renders each one with its references, all related objects of the
     * request through one {@link ReferenceAnnotator#annotateAll} call.
     *
     * @param scope the scope the related objects are read under; must not be {@code null}
     * @param requestType the resolved type of {@code rows}; must not be {@code null}
     * @param rows the objects whose relationships are expanded; must not be {@code null}
     * @param names the relationship short names to expand, non-empty; must not be {@code null}
     * @return for each row's id, each name mapped to its related objects as responses, in stored order
     */
    private Map<UUID, Map<String, List<BusinessObjectResponse>>> relatedResponses(
            Scope scope, TypeDefinition requestType, List<ObjectView> rows, List<String> names) {
        Map<ObjectId, Map<String, List<ObjectView>>> expanded = relatedObjects.expand(scope, requestType, rows, names);
        org.sequeless.ontology.schema.api.Schema schema = metaModelService.schema(scope);
        List<BusinessObjectResponse> flat = new ArrayList<>();
        for (Map<String, List<ObjectView>> byName : expanded.values()) {
            for (List<ObjectView> views : byName.values()) {
                for (ObjectView view : views) {
                    flat.add(ObjectPropertyMapper.toResponse(view, typeOf(schema, view)));
                }
            }
        }
        Iterator<BusinessObjectResponse> annotated =
                referenceAnnotator.annotateAll(flat).iterator();
        Map<UUID, Map<String, List<BusinessObjectResponse>>> result = new HashMap<>();
        for (Map.Entry<ObjectId, Map<String, List<ObjectView>>> row : expanded.entrySet()) {
            Map<String, List<BusinessObjectResponse>> byName = new LinkedHashMap<>();
            for (Map.Entry<String, List<ObjectView>> entry : row.getValue().entrySet()) {
                List<BusinessObjectResponse> responses = new ArrayList<>();
                for (int i = 0; i < entry.getValue().size(); i++) {
                    responses.add(annotated.next());
                }
                byName.put(entry.getKey(), List.copyOf(responses));
            }
            result.put(row.getKey().value(), byName);
        }
        return result;
    }

    /**
     * @param schema the schema the related object's type is read from; must not be {@code null}
     * @param view the related object; must not be {@code null}
     * @return the schema type of the object's own type, which renders its property names
     * @throws TypeNotFoundException if the schema does not declare the object's type
     */
    private static TypeDefinition typeOf(org.sequeless.ontology.schema.api.Schema schema, ObjectView view) {
        return schema.type(view.type().iri())
                .orElseThrow(() -> new TypeNotFoundException(view.type().iri()));
    }

    /**
     * @param type the type's short name or full IRI
     * @param id the object's id
     * @param expand comma-separated relationship short names whose related objects the object carries under {@code
     *     related}, at most three; {@code null}/blank for none
     * @return 200 with the object, plus an {@code ETag} carrying its version
     */
    @Operation(summary = "Read a single object by id")
    @ApiResponse(responseCode = "200", description = "The matching object")
    @ApiResponse(
            responseCode = "400",
            description = "An unknown relationship in expand, more than three names, or more than 200 related objects",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type, or no such object",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @GetMapping("/objects/{type}/{id}")
    public ResponseEntity<BusinessObjectResponse> read(
            @PathVariable("type") String type,
            @PathVariable("id") UUID id,
            @Parameter(description = "Comma-separated relationship short names to expand, at most three")
                    @RequestParam(name = "expand", required = false)
                    String expand) {
        Scope scope = currentScope();
        ObjectView found = objectQueryService.read(scope, type, new ObjectId(id));
        TypeDefinition requestType = metaModelService.describeType(scope, type).type();
        BusinessObjectResponse body = ObjectPropertyMapper.toResponse(found, requestType);
        List<String> names = parseExpand(expand);
        if (!names.isEmpty()) {
            Map<UUID, Map<String, List<BusinessObjectResponse>>> related =
                    relatedResponses(scope, requestType, List.of(found), names);
            body = body.withRelated(related.getOrDefault(found.id().value(), Map.of()));
        }
        return ResponseEntity.ok().eTag(Long.toString(found.version())).body(body);
    }

    /**
     * @param type the type's short name or full IRI
     * @param request the properties to create the object with
     * @return 201 with {@code Location}, an {@code ETag} carrying the new version (always 1), and
     *     the created object
     */
    @Operation(summary = "Create a new object of a type")
    @ApiResponse(responseCode = "201", description = "The created object")
    @ApiResponse(
            responseCode = "400",
            description = "A structural or SHACL validation failure",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping("/objects/{type}")
    public ResponseEntity<BusinessObjectResponse> add(
            @PathVariable("type") String type, @RequestBody CreateObjectRequest request) {
        Scope scope = currentScope();
        BusinessObject created = businessObjectService.add(scope, type, request.properties());
        TypeDefinition requestType = metaModelService.describeType(scope, type).type();
        URI location = URI.create(ServletUriComponentsBuilder.fromCurrentRequestUri()
                .path("/" + created.id().value())
                .build()
                .toUri()
                .getPath());
        return ResponseEntity.created(location)
                .eTag(Long.toString(created.version()))
                .body(ObjectPropertyMapper.toResponse(created, requestType));
    }

    /**
     * @param type the type's short name or full IRI
     * @param id the id of the object to edit
     * @param request the version (nullable) and the properties that fully replace the object's
     *     current ones
     * @param ifMatch the {@code If-Match} header, or {@code null} if absent
     * @return 200 with the updated object, plus an {@code ETag} carrying its new version
     */
    @Operation(summary = "Fully replace an existing object's properties")
    @ApiResponse(responseCode = "200", description = "The updated object")
    @ApiResponse(
            responseCode = "400",
            description = "A structural/SHACL validation failure, a body/If-Match mismatch, or a version below 1",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type, or no such object",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "409",
            description = "The stored object is not at the expected version",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "428",
            description = "Neither a body version nor an If-Match header was supplied",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @PutMapping("/objects/{type}/{id}")
    public ResponseEntity<BusinessObjectResponse> edit(
            @PathVariable("type") String type,
            @PathVariable("id") UUID id,
            @RequestBody UpdateObjectRequest request,
            @Parameter(description = "The version the caller expects the object to currently be at")
                    @RequestHeader(value = "If-Match", required = false)
                    String ifMatch) {
        Scope scope = currentScope();
        long expectedVersion = resolveExpectedVersion(request.version(), ifMatch, VersionSource.EDIT_BODY);
        BusinessObject updated =
                businessObjectService.edit(scope, type, new ObjectId(id), expectedVersion, request.properties());
        TypeDefinition requestType = metaModelService.describeType(scope, type).type();
        return ResponseEntity.ok()
                .eTag(Long.toString(updated.version()))
                .body(ObjectPropertyMapper.toResponse(updated, requestType));
    }

    /**
     * @param type the type's short name or full IRI
     * @param id the id of the object to delete
     * @param version the version the caller read, or {@code null} if the request has no {@code version} parameter
     * @param ifMatch the {@code If-Match} header, or {@code null} if absent
     * @return 204
     */
    @Operation(summary = "Soft-delete an existing object")
    @ApiResponse(responseCode = "204", description = "Deleted")
    @ApiResponse(
            responseCode = "400",
            description = "A version parameter and an If-Match header that differ, or a version below 1",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type, or no such object",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "409",
            description = "The stored object is not at the expected version",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "428",
            description = "Neither a version parameter nor an If-Match header was supplied",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @DeleteMapping("/objects/{type}/{id}")
    public ResponseEntity<Void> delete(
            @PathVariable("type") String type,
            @PathVariable("id") UUID id,
            @Parameter(description = "The version the caller read, which the object must still be at")
                    @RequestParam(value = "version", required = false)
                    Long version,
            @Parameter(description = "The version the caller expects the object to currently be at")
                    @RequestHeader(value = "If-Match", required = false)
                    String ifMatch) {
        long expectedVersion = resolveExpectedVersion(version, ifMatch, VersionSource.DELETE_QUERY);
        businessObjectService.delete(currentScope(), type, new ObjectId(id), OptionalLong.of(expectedVersion));
        return ResponseEntity.noContent().build();
    }

    /**
     * @param type the type's short name or full IRI
     * @param id the object's id
     * @return every {@code sq:UserAction}-triggered transition departing from the object's current
     *     state, each with its availability and (when unavailable) a reason, computed the same way
     *     {@link TransitionService#fire} itself decides whether a requested transition may fire —
     *     transitions triggered by {@code ON_CHANGE}/{@code TIMER}/{@code EXTERNAL_SIGNAL} are
     *     omitted, since {@link TransitionService#fire} would reject a {@code POST} against any of
     *     them (409, not user-fireable). {@code ON_CHANGE} and {@code TIMER} transitions are fired
     *     only by {@link TransitionService#fireAutomated}, which no client request calls; an {@code
     *     EXTERNAL_SIGNAL} transition is fired by the signal request, through {@link
     *     TransitionService#signal}. Filtered here, not inside {@link
     *     StateMachineInterpreter#availableTransitions}, which stays a pure per-object-state
     *     computation shared by every trigger kind.
     */
    @Operation(summary = "List every user-fireable transition available from an object's current state")
    @ApiResponse(responseCode = "200", description = "The available transitions, possibly empty")
    @ApiResponse(
            responseCode = "404",
            description = "No such type, or no such object",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @GetMapping("/objects/{type}/{id}/transitions")
    public List<TransitionResponse> transitions(@PathVariable("type") String type, @PathVariable("id") UUID id) {
        Scope scope = currentScope();
        ObjectView object = objectQueryService.read(scope, type, new ObjectId(id));
        Behaviour behaviour = metaModelService.behaviour(scope);
        StateMachineInterpreter interpreter = new StateMachineInterpreter(expressionPort);
        Set<String> userActionTransitionNames = userActionTransitionNames(behaviour, object);
        Map<String, String> labels = transitionLabels(behaviour, object);
        return interpreter.availableTransitions(scope, behaviour, toObjectState(object)).stream()
                .filter(availability -> userActionTransitionNames.contains(availability.name()))
                .map(availability -> TransitionResponse.from(availability, labels.get(availability.name())))
                .toList();
    }

    /**
     * @param view the object view to take the transition inputs from; must not be {@code null}
     * @return the state a transition is evaluated against: the view's type, state and properties
     */
    private static ObjectState toObjectState(ObjectView view) {
        return new ObjectState(view.type().iri(), view.state(), view.properties());
    }

    /**
     * @param behaviour the behaviour {@code object}'s type's state machine is read from; must not be
     *     {@code null}
     * @param object the object view whose type's state machine is consulted; must not be {@code null}
     * @return the names of every transition on {@code object}'s type's state machine whose {@link
     *     org.sequeless.ontology.behaviour.api.Transition#trigger()} is {@link TriggerKind#USER_ACTION};
     *     empty if the type has no state machine
     */
    private static Set<String> userActionTransitionNames(Behaviour behaviour, ObjectView object) {
        Optional<StateMachineDefinition> machine =
                behaviour.stateMachine(object.type().iri());
        if (machine.isEmpty()) {
            return Set.of();
        }
        return machine.get().transitions().stream()
                .filter(transition -> transition.trigger().kind() == TriggerKind.USER_ACTION)
                .map(org.sequeless.ontology.behaviour.api.Transition::name)
                .collect(Collectors.toSet());
    }

    /**
     * @param behaviour the behaviour {@code object}'s type's state machine is read from; must not be
     *     {@code null}
     * @param object the object view whose type's state machine is consulted; must not be {@code null}
     * @return the display label of every transition on {@code object}'s type's state machine, keyed
     *     by transition name, as {@link TypeResponseMapper#transitionLabel} renders it; empty if the
     *     type has no state machine
     */
    private static Map<String, String> transitionLabels(Behaviour behaviour, ObjectView object) {
        Optional<StateMachineDefinition> machine =
                behaviour.stateMachine(object.type().iri());
        if (machine.isEmpty()) {
            return Map.of();
        }
        return machine.get().transitions().stream()
                .collect(Collectors.toMap(
                        org.sequeless.ontology.behaviour.api.Transition::name,
                        TypeResponseMapper::transitionLabel,
                        (first, second) -> first));
    }

    /**
     * @param type the type's short name or full IRI
     * @param id the id of the object to transition
     * @param name the name of the transition to fire
     * @param request the version (nullable), or {@code null} if the request has no body at all —
     *     unlike {@link #edit}, a transition has no other body content, so a client relying purely
     *     on {@code If-Match} may send no body whatsoever
     * @param ifMatch the {@code If-Match} header, or {@code null} if absent
     * @return 200 with the object after the transition, plus an {@code ETag} carrying its new
     *     version
     */
    @Operation(summary = "Fire a named transition on an existing object")
    @ApiResponse(responseCode = "200", description = "The object after the transition")
    @ApiResponse(
            responseCode = "404",
            description = "No such type, or no such object",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "409",
            description = "The stored object is not at the expected version, or the named transition is"
                    + " not available (no such transition, wrong current state, or its guard"
                    + " failed)",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "428",
            description = "Neither a body version nor an If-Match header was supplied",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping("/objects/{type}/{id}/transitions/{name}")
    public ResponseEntity<BusinessObjectResponse> fireTransition(
            @PathVariable("type") String type,
            @PathVariable("id") UUID id,
            @PathVariable("name") String name,
            @RequestBody(required = false) TransitionRequest request,
            @Parameter(description = "The version the caller expects the object to currently be at")
                    @RequestHeader(value = "If-Match", required = false)
                    String ifMatch) {
        Scope scope = currentScope();
        Long bodyVersion = request == null ? null : request.expectedVersion();
        long expectedVersion = resolveExpectedVersion(bodyVersion, ifMatch, VersionSource.FIRE_BODY);
        BusinessObject updated = transitionService.fire(scope, type, new ObjectId(id), name, expectedVersion);
        TypeDefinition requestType = metaModelService.describeType(scope, type).type();
        return ResponseEntity.ok()
                .eTag(Long.toString(updated.version()))
                .body(ObjectPropertyMapper.toResponse(updated, requestType));
    }

    /**
     * @param type the type's short name or full IRI
     * @param id the id of the object the signal targets
     * @param name the signal name ({@link org.sequeless.ontology.behaviour.api.ExternalSignalTrigger#signalName()})
     * @param body an arbitrary JSON object, or {@code null} if the request has no body at all; the
     *     body is accepted but not recorded or used, and a missing body is treated as {@code Map.of()}
     *     because {@link TransitionService#signal} requires a non-null {@code Map}
     * @return 202 with no body, returned once the transition the signal names has been applied: the
     *     object's update and its {@code TransitionFired} row commit together before this method
     *     returns, see {@link TransitionService#signal}
     */
    @Operation(summary = "Fire the transition a named signal triggers on an object, in the request")
    @ApiResponse(
            responseCode = "202",
            description = "The transition was applied before this reply; its actions run afterwards")
    @ApiResponse(
            responseCode = "400",
            description = "No transition on this type declares a signal named {name}",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "409",
            description = "No transition departing the object's current state has this signal name, or"
                    + " its guard does not pass; the reason is in the body. A concurrent write to the"
                    + " object, so that the stored object is not at the expected version, gives 409"
                    + " stale-object",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type, or no such object",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping("/objects/{type}/{id}/signals/{name}")
    public ResponseEntity<Void> signal(
            @PathVariable("type") String type,
            @PathVariable("id") UUID id,
            @PathVariable("name") String name,
            @RequestBody(required = false) Map<String, Object> body) {
        Scope scope = currentScope();
        transitionService.signal(scope, type, new ObjectId(id), name, body == null ? Map.of() : body);
        return ResponseEntity.accepted().build();
    }

    /** Where an operation takes its version other than {@code If-Match}, as its problem details say it. */
    private enum VersionSource {
        EDIT_BODY("a body 'version'", "Body version"),
        DELETE_QUERY("a 'version' query parameter", "Query parameter version"),
        FIRE_BODY("a body 'expectedVersion'", "Body version");

        private final String required;
        private final String mismatched;

        VersionSource(String required, String mismatched) {
            this.required = required;
            this.mismatched = mismatched;
        }
    }

    private static long resolveExpectedVersion(Long suppliedVersion, String ifMatch, VersionSource source) {
        Long headerVersion = ifMatch == null ? null : parseVersion(ifMatch);
        if (suppliedVersion == null && headerVersion == null) {
            throw new PreconditionRequiredException(source.required);
        }
        if (suppliedVersion != null && headerVersion != null && !suppliedVersion.equals(headerVersion)) {
            throw new PreconditionMismatchException(source.mismatched, suppliedVersion, headerVersion);
        }
        long expectedVersion = suppliedVersion != null ? suppliedVersion : headerVersion;
        if (expectedVersion < 1) {
            throw new InvalidVersionException(expectedVersion);
        }
        return expectedVersion;
    }

    private static long parseVersion(String ifMatch) {
        return Long.parseLong(stripQuotes(ifMatch));
    }

    private static String stripQuotes(String value) {
        String trimmed = value.trim();
        if (trimmed.length() >= 2 && trimmed.startsWith("\"") && trimmed.endsWith("\"")) {
            return trimmed.substring(1, trimmed.length() - 1);
        }
        return trimmed;
    }

    private static Scope currentScope() {
        return new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
    }
}
